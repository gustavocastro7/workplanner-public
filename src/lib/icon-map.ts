import {
  LayoutDashboard,
  Calendar,
  Users,
  UserCog,
  Wrench,
  FileText,
  Settings,
  Code,
  BookOpen,
  MessageSquare,
  MapPin,
  Building2,
  BarChart2,
} from "lucide-react"

export type IconName =
  | "LayoutDashboard"
  | "Calendar"
  | "Users"
  | "UserCog"
  | "Wrench"
  | "FileText"
  | "Settings"
  | "Code"
  | "BookOpen"
  | "MessageSquare"
  | "MapPin"
  | "Building2"
  | "BarChart2"

export const ICON_MAP: Record<IconName, React.ComponentType<React.SVGProps<SVGSVGElement>>> = {
  LayoutDashboard,
  Calendar,
  Users,
  UserCog,
  Wrench,
  FileText,
  Settings,
  Code,
  BookOpen,
  MessageSquare,
  MapPin,
  Building2,
  BarChart2,
}