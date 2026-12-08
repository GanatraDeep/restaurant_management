import { redirect } from "next/navigation";

// No public landing page: "/" goes straight to sign-in. The login page itself
// sends an already-signed-in visitor on to their dashboard. Temporary (307),
// so a landing page can come back later without browsers having cached this.
export default function HomePage() {
  redirect("/login");
}
