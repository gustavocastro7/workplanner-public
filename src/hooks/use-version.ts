"use client"

import { useEffect, useState } from "react"

export function useVersion() {
  const [version, setVersion] = useState<string>("--")

  useEffect(() => {
    fetch("/api/health")
      .then((res) => res.json())
      .then((data) => setVersion(data.version ?? "--"))
      .catch(() => setVersion("--"))
  }, [])

  return { version }
}