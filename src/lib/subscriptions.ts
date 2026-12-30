import Subscription from "@/models/Subscription"
import Tenant from "@/models/Tenant"
import { sendEmail } from "@/lib/email"

// FR-032: when a subscription's period ends, flip it (and the tenant) to
// Overdue and immediately notify the company's contact email. Actual
// suspension/cancellation — and cascading appointment cancellation — is a
// deliberate super admin action (see PUT /api/superadmin/companies/[id]),
// not automatic.
export async function checkExpiredSubscriptions() {
  const now = new Date()
  const expired = await Subscription.find({
    status: { $in: ["trial", "active"] },
    currentPeriodEnd: { $lt: now },
  })

  const results: Array<{ tenantId: unknown; notified: boolean }> = []

  for (const subscription of expired) {
    subscription.status = "overdue"
    await subscription.save()

    const tenant = await Tenant.findByIdAndUpdate(subscription.tenantId, { subscriptionStatus: "overdue" }, { new: true })

    let notified = false
    if (tenant?.contactEmail) {
      const result = await sendEmail({
        to: tenant.contactEmail,
        subject: "Sua assinatura do WorkPlanner venceu",
        html: `<p>Olá,</p><p>A assinatura da empresa <strong>${tenant.name}</strong> venceu em ${subscription.currentPeriodEnd.toLocaleDateString(
          "pt-BR"
        )}. Regularize o pagamento para evitar a suspensão da conta.</p>`,
      })
      notified = result.success
    }

    results.push({ tenantId: subscription.tenantId, notified })
  }

  return results
}
