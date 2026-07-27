import { redirect } from "next/navigation";

// /admin/docs → muestra la introducción.
export default function DocsIndex() {
  redirect("/admin/docs/README");
}
