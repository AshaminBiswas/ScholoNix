import { permanentRedirect } from "next/navigation";

export default function LegacyProductMobileAppRedirect() {
  permanentRedirect("/features/mobile");
}
