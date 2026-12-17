import {
  BookOpenText,
  ClipboardList,
  Leaf,
  MessageCircleHeart
} from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { conversationGroupForPath } from "../lib/conversationGroups";
import { useAppStore } from "../store/useAppStore";

const items = [
  { path: "/chat", label: "智能问药", icon: MessageCircleHeart },
  { path: "/catalog", label: "药品百科", icon: BookOpenText },
  { path: "/herbs", label: "识中药材", icon: Leaf },
  { path: "/multi-drug", label: "多药对账", icon: ClipboardList }
];

export function DiscoveryNav() {
  const navigate = useNavigate();
  const location = useLocation();
  const role = useAppStore((state) => state.role);
  const currentGroup = conversationGroupForPath(
    location.pathname,
    new URLSearchParams(location.search)
  );
  const visibleItems = items.filter((item) => {
    if (role === "elder" && item.path === "/multi-drug") return false;
    if (role === "family" && item.path === "/chat") return false;
    return true;
  });
  return (
    <nav className="discovery-nav" aria-label="识药与问药功能">
      {visibleItems.map(({ path, label, icon: Icon }) => {
        const active =
          location.pathname === path ||
          location.pathname.startsWith(`${path}/`);
        return (
          <button
            type="button"
            className={active ? "active" : ""}
            aria-current={active ? "page" : undefined}
            key={path}
            onClick={() =>
              navigate(
                path === "/chat"
                  ? `/chat?group=${encodeURIComponent(currentGroup)}`
                  : path
              )
            }
          >
            <Icon size={19} aria-hidden="true" />
            {label}
          </button>
        );
      })}
    </nav>
  );
}
