import { useState } from "react"

function useSaveAction<T>(fn: () => Promise<T>) {
  const [status, setStatus] = useState<"idle" | "saving" | "success" | "error">("idle")
  const [error, setError] = useState<string | undefined>(undefined)

  const run = async (): Promise<T | undefined> => {
    setStatus("saving")
    setError(undefined)
    try {
      const result = await fn()
      setStatus("success")
      return result
    } catch (e: any) {
      setStatus("error")
      setError(e.message || "Erro ao salvar")
      throw e
    }
  }

  return { status, error, run }
}

export { useSaveAction }