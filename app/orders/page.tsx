"use client";

import { useCallback, useEffect, useState } from "react";
import OperationsShell from "../../components/operations/OperationsShell";
import { fetchOrderRequests, getSession, type OrderRequest } from "../../lib/supabase-browser";

export default function OrdersPage() {
  const [orders, setOrders] = useState<OrderRequest[]>([]);
  const [userId, setUserId] = useState("");
  const [notice, setNotice] = useState("Loading orders…");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setNotice("");
    setOrders([]);
    try {
      const session = await getSession();
      if (!session) { setNotice("Sign in on the marketplace to view your orders."); return; }
      const requests = await fetchOrderRequests(session);
      setUserId(session.user.id);
      setOrders(requests);
      if (!requests.length) setNotice("No order requests yet.");
    } catch {
      setNotice("Unable to load order requests. Try refreshing.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { const timer = setTimeout(() => void load(), 0); return () => clearTimeout(timer); }, [load]);

  return (
    <OperationsShell eyebrow="FUAD SMART" title="Orders" description="See the requests you sent and the requests for your listings.">
      <section className="ops-card">
        <button type="button" className="ops-button secondary" disabled={loading} onClick={() => void load()}>Refresh</button>
        {loading ? <p role="status">Loading orders…</p> : notice && <p role="status">{notice}</p>}
        <div className="ops-list">
          {orders.map((order) => (
            <article key={order.id} className="ops-card">
              <h2>{order.listing_title}</h2>
              <p>{order.seller_id === userId ? "Received request" : "Sent request"}</p>
              <p>Quantity: {order.quantity}</p>
              <p>Delivery location: {order.delivery_location}</p>
              <time dateTime={order.created_at}>{new Date(order.created_at).toLocaleString()}</time>
            </article>
          ))}
        </div>
      </section>
    </OperationsShell>
  );
}
