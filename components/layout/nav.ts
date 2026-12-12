import { Brain, FlaskConical, LayoutDashboard, MessageSquare, Plug, Settings, Activity } from "lucide-react";

export const NAV = [
  { group: "Workspace", items: [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/chat", label: "Chat", icon: MessageSquare }] },
  { group: "Intelligence", items: [
    { href: "/knowledge", label: "Knowledge Base", icon: Brain },
    { href: "/research", label: "Research", icon: FlaskConical },
    { href: "/mcp", label: "MCP Hub", icon: Plug }] },
  { group: "System", items: [
    { href: "/monitor", label: "System Status", icon: Activity },
    { href: "/settings", label: "Settings", icon: Settings }] },
];
