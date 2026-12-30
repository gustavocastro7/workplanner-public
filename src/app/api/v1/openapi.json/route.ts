import { NextResponse } from "next/server"

const OPENAPI_SPEC = {
  openapi: "3.0.3",
  info: {
    title: "WorkPlanner Public API",
    description: "REST API for managing service scheduling. Authenticate with API keys.",
    version: "1.0.0",
    contact: { name: "WorkPlanner Support" },
  },
  servers: [
    { url: "/api/v1", description: "Current version" },
  ],
  security: [{ ApiKeyAuth: [] }, { BearerAuth: [] }],
  components: {
    securitySchemes: {
      ApiKeyAuth: {
        type: "apiKey" as const,
        in: "header" as const,
        name: "X-Api-Key",
        description: "API key obtained from admin settings",
      },
      BearerAuth: {
        type: "http" as const,
        scheme: "bearer",
        description: "API key as Bearer token",
      },
    },
    schemas: {
      Error: {
        type: "object" as const,
        properties: {
          error: { type: "string" as const },
          details: {
            type: "array" as const,
            items: {
              type: "object" as const,
              properties: {
                field: { type: "string" as const },
                message: { type: "string" as const },
              },
            },
          },
        },
        required: ["error"],
      },
      Pagination: {
        type: "object" as const,
        properties: {
          total: { type: "integer" as const },
          limit: { type: "integer" as const },
          offset: { type: "integer" as const },
        },
      },
      Appointment: {
        type: "object" as const,
        properties: {
          _id: { type: "string" as const },
          clientId: { type: "string" as const },
          clientName: { type: "string" as const },
          locationId: { type: "string" as const },
          locationName: { type: "string" as const },
          locationNote: { type: "string" as const },
          serviceId: { type: "string" as const },
          serviceName: { type: "string" as const },
          providerId: { type: "string" as const, nullable: true },
          providerName: { type: "string" as const, nullable: true },
          date: { type: "string" as const, format: "date" },
          startTime: { type: "string" as const },
          endTime: { type: "string" as const },
          clientCharge: { type: "number" as const },
          providerPayment: { type: "number" as const },
          profit: { type: "number" as const },
          status: {
            type: "string" as const,
            enum: ["scheduled", "confirmed", "in_execution", "executed", "canceled", "rescheduled"],
          },
          notes: { type: "string" as const },
          createdAt: { type: "string" as const, format: "date-time" },
          updatedAt: { type: "string" as const, format: "date-time" },
        },
      },
      Client: {
        type: "object" as const,
        properties: {
          _id: { type: "string" as const },
          name: { type: "string" as const },
          businessName: { type: "string" as const },
          document: { type: "string" as const },
          email: { type: "string" as const, format: "email" },
          phone: { type: "string" as const },
          status: { type: "string" as const, enum: ["active", "inactive"] },
          createdAt: { type: "string" as const, format: "date-time" },
          updatedAt: { type: "string" as const, format: "date-time" },
        },
      },
      Provider: {
        type: "object" as const,
        properties: {
          _id: { type: "string" as const },
          name: { type: "string" as const },
          document: { type: "string" as const },
          email: { type: "string" as const, format: "email" },
          phone: { type: "string" as const },
          isActive: { type: "boolean" as const },
          createdAt: { type: "string" as const, format: "date-time" },
          updatedAt: { type: "string" as const, format: "date-time" },
        },
      },
      Service: {
        type: "object" as const,
        properties: {
          _id: { type: "string" as const },
          name: { type: "string" as const },
          category: { type: "string" as const },
          description: { type: "string" as const },
          estimatedDuration: { type: "integer" as const },
          isActive: { type: "boolean" as const },
          createdAt: { type: "string" as const, format: "date-time" },
          updatedAt: { type: "string" as const, format: "date-time" },
        },
      },
      FinancialTransaction: {
        type: "object" as const,
        properties: {
          _id: { type: "string" as const },
          type: { type: "string" as const, enum: ["receivable", "payable"] },
          clientId: { type: "string" as const, nullable: true },
          providerId: { type: "string" as const, nullable: true },
          amount: { type: "number" as const },
          status: { type: "string" as const, enum: ["open", "paid", "overdue"] },
          dueDate: { type: "string" as const, format: "date-time" },
          paidAt: { type: "string" as const, format: "date-time", nullable: true },
          description: { type: "string" as const },
          createdAt: { type: "string" as const, format: "date-time" },
          updatedAt: { type: "string" as const, format: "date-time" },
        },
      },
    },
    parameters: {
      Limit: {
        name: "limit",
        in: "query" as const,
        schema: { type: "integer" as const, default: 20, minimum: 1, maximum: 100 },
        description: "Number of results per page",
      },
      Offset: {
        name: "offset",
        in: "query" as const,
        schema: { type: "integer" as const, default: 0, minimum: 0 },
        description: "Number of results to skip",
      },
      Sort: {
        name: "sort",
        in: "query" as const,
        schema: { type: "string" as const },
        description: "Sort field. Prefix with - for descending (e.g. -date)",
      },
    },
  },
  paths: {
    "/health": {
      get: {
        summary: "Health check",
        tags: ["System"],
        security: [],
        responses: {
          "200": {
            description: "API is healthy",
            content: { "application/json": { schema: { type: "object" as const, properties: { status: { type: "string" as const }, version: { type: "string" as const }, timestamp: { type: "string" as const } } } } },
          },
        },
      },
    },
    "/appointments": {
      get: {
        summary: "List appointments",
        tags: ["Appointments"],
        parameters: [
          { $ref: "#/components/parameters/Limit" },
          { $ref: "#/components/parameters/Offset" },
          { $ref: "#/components/parameters/Sort" },
          { name: "status", in: "query" as const, schema: { type: "string" as const } },
          { name: "clientId", in: "query" as const, schema: { type: "string" as const } },
          { name: "providerId", in: "query" as const, schema: { type: "string" as const } },
          { name: "from", in: "query" as const, schema: { type: "string" as const, format: "date" } },
          { name: "to", in: "query" as const, schema: { type: "string" as const, format: "date" } },
        ],
        responses: {
          "200": { description: "Paginated list of appointments" },
          "401": { description: "Invalid API key" },
          "429": { description: "Rate limit exceeded" },
        },
      },
      post: {
        summary: "Create appointment",
        tags: ["Appointments"],
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/Appointment" } } } },
        responses: {
          "201": { description: "Appointment created" },
          "400": { description: "Validation error" },
          "401": { description: "Invalid API key" },
        },
      },
    },
    "/appointments/{id}": {
      get: { summary: "Get appointment", tags: ["Appointments"], parameters: [{ name: "id", in: "path" as const, required: true, schema: { type: "string" as const } }], responses: { "200": { description: "Appointment details" }, "404": { description: "Not found" } } },
      put: { summary: "Update appointment", tags: ["Appointments"], parameters: [{ name: "id", in: "path" as const, required: true, schema: { type: "string" as const } }], responses: { "200": { description: "Appointment updated" }, "404": { description: "Not found" } } },
      delete: { summary: "Cancel appointment", tags: ["Appointments"], parameters: [{ name: "id", in: "path" as const, required: true, schema: { type: "string" as const } }], responses: { "200": { description: "Appointment canceled" }, "404": { description: "Not found" } } },
    },
    "/clients": {
      get: { summary: "List clients", tags: ["Clients"], parameters: [{ $ref: "#/components/parameters/Limit" }, { $ref: "#/components/parameters/Offset" }, { name: "status", in: "query" as const, schema: { type: "string" as const } }, { name: "search", in: "query" as const, schema: { type: "string" as const } }], responses: { "200": { description: "Paginated list of clients" } } },
      post: { summary: "Create client", tags: ["Clients"], responses: { "201": { description: "Client created" } } },
    },
    "/clients/{id}": {
      get: { summary: "Get client", tags: ["Clients"], parameters: [{ name: "id", in: "path" as const, required: true, schema: { type: "string" as const } }], responses: { "200": { description: "Client details" } } },
      put: { summary: "Update client", tags: ["Clients"], parameters: [{ name: "id", in: "path" as const, required: true, schema: { type: "string" as const } }], responses: { "200": { description: "Client updated" } } },
      delete: { summary: "Delete client", tags: ["Clients"], parameters: [{ name: "id", in: "path" as const, required: true, schema: { type: "string" as const } }], responses: { "200": { description: "Client deleted" } } },
    },
    "/providers": {
      get: { summary: "List providers", tags: ["Providers"], parameters: [{ $ref: "#/components/parameters/Limit" }, { $ref: "#/components/parameters/Offset" }], responses: { "200": { description: "Paginated list of providers" } } },
      post: { summary: "Create provider", tags: ["Providers"], responses: { "201": { description: "Provider created" } } },
    },
    "/providers/{id}": {
      get: { summary: "Get provider", tags: ["Providers"], parameters: [{ name: "id", in: "path" as const, required: true, schema: { type: "string" as const } }], responses: { "200": { description: "Provider details" } } },
      put: { summary: "Update provider", tags: ["Providers"], parameters: [{ name: "id", in: "path" as const, required: true, schema: { type: "string" as const } }], responses: { "200": { description: "Provider updated" } } },
      delete: { summary: "Delete provider", tags: ["Providers"], parameters: [{ name: "id", in: "path" as const, required: true, schema: { type: "string" as const } }], responses: { "200": { description: "Provider deleted" } } },
    },
    "/services": {
      get: { summary: "List services", tags: ["Services"], parameters: [{ $ref: "#/components/parameters/Limit" }, { $ref: "#/components/parameters/Offset" }], responses: { "200": { description: "Paginated list of services" } } },
      post: { summary: "Create service", tags: ["Services"], responses: { "201": { description: "Service created" } } },
    },
    "/services/{id}": {
      get: { summary: "Get service", tags: ["Services"], parameters: [{ name: "id", in: "path" as const, required: true, schema: { type: "string" as const } }], responses: { "200": { description: "Service details" } } },
      put: { summary: "Update service", tags: ["Services"], parameters: [{ name: "id", in: "path" as const, required: true, schema: { type: "string" as const } }], responses: { "200": { description: "Service updated" } } },
      delete: { summary: "Delete service", tags: ["Services"], parameters: [{ name: "id", in: "path" as const, required: true, schema: { type: "string" as const } }], responses: { "200": { description: "Service deleted" } } },
    },
    "/financial": {
      get: { summary: "List financial transactions", tags: ["Financial"], parameters: [{ $ref: "#/components/parameters/Limit" }, { $ref: "#/components/parameters/Offset" }, { name: "type", in: "query" as const, schema: { type: "string" as const, enum: ["receivable", "payable"] } }, { name: "status", in: "query" as const, schema: { type: "string" as const, enum: ["open", "paid", "overdue"] } }], responses: { "200": { description: "Paginated list of transactions with summary" } } },
    },
    "/financial/{id}": {
      get: { summary: "Get financial transaction", tags: ["Financial"], parameters: [{ name: "id", in: "path" as const, required: true, schema: { type: "string" as const } }], responses: { "200": { description: "Transaction details" } } },
    },
  },
}

export async function GET() {
  return NextResponse.json(OPENAPI_SPEC, {
    headers: {
      "Cache-Control": "public, max-age=3600",
    },
  })
}
