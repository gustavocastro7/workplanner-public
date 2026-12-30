window.DOCS_DATA = window.DOCS_DATA || {}
window.DOCS_DATA.links = {
  notion: "https://example.com/notion",
  items: [
    { label: "Produção", url: "https://workplanner.example.com", note: "Vercel + MongoDB Atlas" },
    { label: "Health de produção", url: "https://workplanner.example.com/api/health", note: "200 quando app e banco estão no ar" },
    { label: "OpenAPI", url: "https://workplanner.example.com/api/v1/openapi.json", note: "Contrato da API pública" },
    { label: "App local", url: "http://localhost:4200", note: "npm run dev ou docker compose up" },
    { label: "Mailhog local", url: "http://localhost:4202", note: "E-mails enviados em desenvolvimento" },
  ],
}
