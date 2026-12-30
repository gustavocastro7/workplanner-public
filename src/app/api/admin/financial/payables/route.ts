import { withTenantIsolation } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import FinancialAccount from "@/models/FinancialAccount"
import ServiceFact from "@/models/ServiceFact"
import { markOverdueTransactions } from "@/lib/ledger"
import { NextRequest, NextResponse } from "next/server"
import type { PipelineStage } from "mongoose"

// FR-014: accounts payable per provider, with Open/Paid status.
// Now includes appointment details for operational traceability.
export async function GET(request: NextRequest) {
  return withTenantIsolation(request, async (req, tenant) => {
    try {
      await connectDB()
      await markOverdueTransactions(tenant._id)

      const { searchParams } = new URL(req.url)
      const status = searchParams.get("status")
      const page = parseInt(searchParams.get("page") || "1", 10)
      const limit = parseInt(searchParams.get("limit") || "25", 10)
      const skip = (page - 1) * limit

      const pipeline: PipelineStage[] = [
        { $match: { tenantId: tenant._id, type: "provider" } },
        { $unwind: "$transactions" },
        ...(status ? [{ $match: { "transactions.status": status } }] : []),
        {
          $lookup: { from: "providers", localField: "ownerId", foreignField: "_id", as: "provider" },
        },
        { $unwind: { path: "$provider", preserveNullAndEmptyArrays: true } },
        // Join with ServiceFact for appointment details
        {
          $lookup: {
            from: "servicefacts",
            localField: "transactions.referenceId",
            foreignField: "_id",
            as: "appointment",
          },
        },
        { $unwind: { path: "$appointment", preserveNullAndEmptyArrays: true } },
        {
          $project: {
            _id: "$transactions._id",
            accountId: "$_id",
            providerId: "$ownerId",
            providerName: "$provider.name",
            amount: "$transactions.amount",
            amountPaid: "$transactions.amountPaid",
            remaining: { $subtract: ["$transactions.amount", { $ifNull: ["$transactions.amountPaid", 0] }] },
            description: "$transactions.description",
            status: "$transactions.status",
            dueDate: "$transactions.dueDate",
            paidAt: "$transactions.paidAt",
            createdAt: "$transactions.createdAt",
            // Appointment details
            appointmentId: "$appointment._id",
            appointmentStatus: "$appointment.status",
            appointmentDate: "$appointment.date",
            appointmentStartTime: "$appointment.startTime",
            appointmentEndTime: "$appointment.endTime",
            serviceNames: "$appointment.items.serviceSnapshot.name",
            clientName: "$appointment.clientSnapshot.name",
            paymentStatus: "$appointment.paymentStatus",
          },
        },
        { $sort: { dueDate: 1 } },
        { $skip: skip },
        { $limit: limit },
      ]

      const totalPipeline: PipelineStage[] = [
        { $match: { tenantId: tenant._id, type: "provider" } },
        { $unwind: "$transactions" },
        ...(status ? [{ $match: { "transactions.status": status } }] : []),
        { $count: "total" },
      ]

      const [payablesResult, totalResult] = await Promise.all([
        FinancialAccount.aggregate(pipeline),
        FinancialAccount.aggregate(totalPipeline),
      ])

      const total = totalResult[0]?.total || 0

      return NextResponse.json({
        payables: payablesResult,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      })
    } catch (error) {
      console.error("Error fetching payables:", error)
      return NextResponse.json({ error: "Failed to fetch payables" }, { status: 500 })
    }
  })
}