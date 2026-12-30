import { z } from "zod"

// Base schemas
export const PaginationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
  sort: z.string().optional(),
})

export const DateRangeQuerySchema = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
})

// Appointment schemas
export const AppointmentSchema = z.object({
  _id: z.string(),
  clientId: z.string(),
  clientName: z.string().optional(),
  locationId: z.string(),
  locationName: z.string().optional(),
  serviceId: z.string(),
  serviceName: z.string().optional(),
  providerId: z.string().nullable().optional(),
  providerName: z.string().nullable().optional(),
  date: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  clientCharge: z.number(),
  providerPayment: z.number(),
  status: z.enum(["scheduled", "confirmed", "in_execution", "executed", "canceled", "rescheduled"]),
  notes: z.string().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
})

export const AppointmentListResponseSchema = z.object({
  appointments: z.array(AppointmentSchema),
  total: z.number().int().nonnegative(),
  limit: z.number().int().positive(),
  offset: z.number().int().nonnegative(),
})

export const AppointmentCreateSchema = z.object({
  clientId: z.string(),
  locationId: z.string().optional(),
  locationNote: z.string().optional(),
  serviceId: z.string(),
  providerId: z.string().optional(),
  date: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  clientCharge: z.number().nonnegative(),
  providerPayment: z.number().nonnegative(),
  notes: z.string().optional(),
})

// Client schemas
export const ClientSchema = z.object({
  _id: z.string(),
  name: z.string(),
  businessName: z.string().optional(),
  document: z.string().optional(),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().optional(),
  status: z.enum(["active", "inactive"]),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
})

export const ClientListResponseSchema = z.object({
  clients: z.array(ClientSchema),
  total: z.number().int().nonnegative(),
  limit: z.number().int().positive(),
  offset: z.number().int().nonnegative(),
})

export const ClientCreateSchema = z.object({
  name: z.string().min(1, "Name is required"),
  businessName: z.string().optional(),
  document: z.string().optional(),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().optional(),
  status: z.enum(["active", "inactive"]).default("active"),
  notes: z.string().optional(),
})

// Provider schemas
export const ProviderSchema = z.object({
  _id: z.string(),
  name: z.string(),
  document: z.string().optional(),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().optional(),
  isActive: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
})

export const ProviderListResponseSchema = z.object({
  providers: z.array(ProviderSchema),
  total: z.number().int().nonnegative(),
  limit: z.number().int().positive(),
  offset: z.number().int().nonnegative(),
})

export const ProviderCreateSchema = z.object({
  name: z.string().min(1, "Name is required"),
  document: z.string().optional(),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().optional(),
  isActive: z.boolean().default(true),
})

// Service schemas
export const ServiceSchema = z.object({
  _id: z.string(),
  name: z.string(),
  category: z.string(),
  description: z.string().optional(),
  estimatedDuration: z.number().int().positive(),
  isActive: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
})

export const ServiceListResponseSchema = z.object({
  services: z.array(ServiceSchema),
  total: z.number().int().nonnegative(),
  limit: z.number().int().positive(),
  offset: z.number().int().nonnegative(),
})

export const ServiceCreateSchema = z.object({
  name: z.string().min(1, "Name is required"),
  category: z.string().min(1, "Category is required"),
  description: z.string().optional(),
  estimatedDuration: z.number().int().positive(),
  isActive: z.boolean().default(true),
})

// Financial schemas
export const FinancialTransactionSchema = z.object({
  _id: z.string(),
  type: z.enum(["receivable", "payable"]),
  clientId: z.string().nullable().optional(),
  providerId: z.string().nullable().optional(),
  amount: z.number(),
  status: z.enum(["open", "paid", "overdue"]),
  dueDate: z.string().datetime(),
  paidAt: z.string().datetime().nullable().optional(),
  description: z.string().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
})

export const FinancialListResponseSchema = z.object({
  transactions: z.array(FinancialTransactionSchema),
  total: z.number().int().nonnegative(),
  limit: z.number().int().positive(),
  offset: z.number().int().nonnegative(),
  summary: z.object({
    totalReceivable: z.number(),
    totalPayable: z.number(),
    totalOverdue: z.number(),
  }),
})

export const ErrorResponseSchema = z.object({
  error: z.string(),
  details: z.array(
    z.object({
      field: z.string(),
      message: z.string(),
    })
  ).optional(),
})
