// @vitest-environment jsdom
import { describe, it, expect } from "vitest"
import { render, screen, within } from "@testing-library/react"
import { TotalsSummary } from "@/components/service-fact/totals-summary"
import { computeFactTotals } from "@/lib/service-fact/totals"

const totals = {
  subtotal: 90,
  discountTotal: 10,
  expensesTotal: 5,
  creditsTotal: 0,
  totalToCharge: 90,
  totalProviderPayment: 60,
  profit: 25,
}

describe("TotalsSummary", () => {
  it("shows total to charge and provider payment with two decimals", () => {
    render(<TotalsSummary totals={totals} />)
    expect(within(screen.getByTestId("total-to-charge")).getByText(/90[.,]00/)).toBeTruthy()
    expect(within(screen.getByTestId("provider-payment")).getByText(/60[.,]00/)).toBeTruthy()
  })

  it("renders every line of the breakdown", () => {
    render(<TotalsSummary totals={totals} />)
    expect(within(screen.getByTestId("subtotal")).getByText(/90[.,]00/)).toBeTruthy()
    expect(within(screen.getByTestId("discounts")).getByText(/10[.,]00/)).toBeTruthy()
    expect(within(screen.getByTestId("credits")).getByText(/0[.,]00/)).toBeTruthy()
    expect(within(screen.getByTestId("expenses")).getByText(/5[.,]00/)).toBeTruthy()
    expect(within(screen.getByTestId("profit")).getByText(/25[.,]00/)).toBeTruthy()
  })

  it("formats fractional values with two decimals", () => {
    const fractional = computeFactTotals({
      items: [{ quantity: 3, unitPrice: 33.333, providerPayment: 10.5 }],
      expenses: [],
      credits: [],
    })
    render(<TotalsSummary totals={fractional} />)
    expect(within(screen.getByTestId("total-to-charge")).getByText(/100[.,]00/)).toBeTruthy()
    expect(within(screen.getByTestId("provider-payment")).getByText(/10[.,]50/)).toBeTruthy()
  })

  it("marks a negative profit", () => {
    render(<TotalsSummary totals={{ ...totals, profit: -12.5 }} />)
    expect(within(screen.getByTestId("profit")).getByText(/-.*12[.,]50/)).toBeTruthy()
  })
})
