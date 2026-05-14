import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";

export function JoinPage() {
  const { token = "" } = useParams();
  const nav = useNavigate();
  const auth = useAuth();
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (auth.loading) return;
    if (!auth.user) {
      sessionStorage.setItem("post_login_redirect", `/join/${token}`);
      nav("/login");
      return;
    }
    api<{ document_id: string }>(`/documents/join/${token}`, { method: "POST" })
      .then((r) => nav(`/b/${r.document_id}`))
      .catch((e) => setErr(String(e)));
  }, [token, auth.loading, auth.user, nav]);

  if (err) {
    return (
      <div className="p-8 max-w-md mx-auto">
        <h1 className="text-lg font-semibold mb-2">Couldn't join</h1>
        <p className="text-sm text-red-600">{err}</p>
        <button
          onClick={() => nav("/docs")}
          className="text-sm text-neutral-500 hover:text-neutral-900 mt-3"
        >
          ← Boards
        </button>
      </div>
    );
  }

  return <div className="p-8 text-sm text-neutral-500">Joining...</div>;
}
