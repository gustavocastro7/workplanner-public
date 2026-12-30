import { describe, it, expect } from "vitest"
import { ICON_MAP } from "@/lib/icon-map"

describe("icon-map", () => {
  it("ICON_MAP contains all nav icon names used in NAV_CONFIG", () => {
    // All icon names used in NAV_CONFIG for all 4 roles
    const expectedIcons = new Set([
      "LayoutDashboard",
      "Calendar",
      "Users",
      "UserCog",
      "Wrench",
      "FileText",
      "Settings",
      "Code",
      "BookOpen",
      "MessageSquare",
      "MapPin",
      "Building2",
      "BarChart2",
    ])

    const availableIcons = new Set(Object.keys(ICON_MAP))

    // Every expected icon should be available
    expectedIcons.forEach((icon) => {
      expect(availableIcons.has(icon)).toBe(true)
    })

    // No extra icons outside the expected set (optional strict check)
    ;(availableIcons as Set<string>).forEach((icon) => {
      expect(expectedIcons.has(icon)).toBe(true)
    })
  })
})