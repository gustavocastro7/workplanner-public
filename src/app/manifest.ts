import type { MetadataRoute } from "next"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "WorkPlanner",
    short_name: "WorkPlanner",
    description: "Gestão de serviços em campo",
    start_url: "/provider",
    display: "standalone",
    background_color: "#1c2128",
    theme_color: "#161b22",
    orientation: "portrait",
    icons: [
      { src: "/icons/icon-192.svg", sizes: "192x192", type: "image/svg+xml" },
      { src: "/icons/icon-512.svg", sizes: "512x512", type: "image/svg+xml" },
      { src: "/icons/icon-512.svg", sizes: "512x512", type: "image/svg+xml", purpose: "maskable" },
    ],
  }
}