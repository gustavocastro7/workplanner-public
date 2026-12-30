"use client"

import dynamicImport from "next/dynamic"



import "swagger-ui-react/swagger-ui.css"

const SwaggerUI = dynamicImport(() => import("swagger-ui-react"), { ssr: false })

export default function ApiDocsPage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-6xl px-4 py-6">
        <h1 className="mb-4 text-2xl font-bold">WorkPlanner API Documentation</h1>
        <SwaggerUI
          spec={{ url: "/api-docs/swagger.json" }}
          requestInterceptor={(req) => {
            req.headers = req.headers || {};
            req.headers["Content-Type"] = "application/json";
            return req;
          }}
        />
      </div>
    </div>
  )
}