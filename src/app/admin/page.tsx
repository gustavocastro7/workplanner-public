export const dynamic = "force-dynamic";

export default function AdminPage() {
  return (
    <script dangerouslySetInnerHTML={{ __html: "window.location.href = '/admin/dashboard';" }} />
  );
}