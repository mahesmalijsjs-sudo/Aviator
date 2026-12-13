// =========================================================================
// CLOUDFLARE WORKER: AUTO-UTR VERIFICATION FOR PHONEPE BUSINESS + FIREBASE
// =========================================================================
// Deploy this on Cloudflare Workers (free tier) and set `FIREBASE_DB_URL`
// in Worker Environment Variables:
//   FIREBASE_DB_URL = "https://investpro-c1db5-default-rtdb.firebaseio.com"
//   WEBHOOK_SECRET  = "your_secret_token_here"
//
// MacroDroid Action (on PhonePe Business notification/SMS):
//   HTTP POST -> https://<your-worker>.workers.dev/auto-utr
//   Headers  -> Content-Type: application/json
//   Body     -> {"secret":"your_secret_token_here","text":"[not_body]"}
// =========================================================================

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type"
        }
      });
    }

    if (request.method !== "POST") {
      return new Response(JSON.stringify({ ok: false, error: "POST only" }), { status: 405 });
    }

    try {
      const body = await request.json();
      const secret = env.WEBHOOK_SECRET || "";
      if (secret && body.secret !== secret) {
        return new Response(JSON.stringify({ ok: false, error: "Unauthorized" }), { status: 401 });
      }

      const rawText = String(body.text || body.message || "");

      // Extract 12-digit UTR (common Indian bank/UPI UTR pattern)
      const utrMatch = rawText.match(/\b(\d{12})\b/) || rawText.match(/(?:UTR|Ref(?:erence)?\s*(?:No|ID)?[:\s-]*)([A-Za-z0-9]{10,16})/i);
      const extractedUtr = utrMatch ? utrMatch[1] : (body.utr ? String(body.utr).trim() : "");

      // Extract INR Amount (e.g. Rs. 100, ₹100.00, INR 500)
      const amtMatch = rawText.match(/(?:₹|Rs\.?|INR)\s*([0-9]+(?:\.[0-9]{1,2})?)/i);
      const extractedAmt = amtMatch ? parseFloat(amtMatch[1]) : (body.amount ? parseFloat(body.amount) : 0);

      if (!extractedUtr) {
        return new Response(JSON.stringify({ ok: false, error: "UTR not found in alert" }), { status: 400 });
      }

      const dbBase = (env.FIREBASE_DB_URL || "https://investpro-c1db5-default-rtdb.firebaseio.com").replace(/\/$/, "");

      // Fetch pending transactions from Firebase Realtime Database
      const txnsRes = await fetch(`${dbBase}/aviator_txns.json`);
      const txnsData = await txnsRes.json();

      if (!txnsData) {
        return new Response(JSON.stringify({ ok: false, message: "No transactions in DB" }), { status: 200 });
      }

      let matchedTxnKey = null;
      let matchedTxn = null;

      for (const [key, txn] of Object.entries(txnsData)) {
        if (!txn || txn.type !== "deposit" || txn.status !== "Pending") continue;
        const storedRef = String(txn.reference || "").trim();
        const amtMatches = !extractedAmt || Math.abs(parseFloat(txn.amount) - extractedAmt) < 0.5;
        if (storedRef === extractedUtr && amtMatches) {
          matchedTxnKey = key;
          matchedTxn = txn;
          break;
        }
      }

      if (!matchedTxnKey || !matchedTxn) {
        return new Response(JSON.stringify({
          ok: false,
          message: "No matching pending deposit found",
          utr: extractedUtr,
          amount: extractedAmt
        }), { status: 200 });
      }

      const creditAmt = parseFloat(matchedTxn.amount) || 0;
      const mobile = String(matchedTxn.mobile || "").trim();

      // 1. Mark transaction Approved
      await fetch(`${dbBase}/aviator_txns/${matchedTxnKey}.json`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "Approved", autoApprovedAt: Date.now(), verifiedUtr: extractedUtr })
      });

      // 2. Credit user's balance AND add equal play requirement (remainingWager)
      if (mobile && creditAmt > 0) {
        const userRes = await fetch(`${dbBase}/aviator_users/${mobile}.json`);
        const userData = (await userRes.json()) || { mobile, balance: 0, remainingWager: 0 };
        const newBal = (parseFloat(userData.balance) || 0) + creditAmt;
        const newWager = (parseFloat(userData.remainingWager) || 0) + creditAmt;

        await fetch(`${dbBase}/aviator_users/${mobile}.json`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ balance: newBal, remainingWager: newWager })
        });
      }

      return new Response(JSON.stringify({
        ok: true,
        approvedTxnId: matchedTxnKey,
        mobile,
        creditedAmount: creditAmt,
        utr: extractedUtr
      }), {
        status: 200,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
      });

    } catch (err) {
      return new Response(JSON.stringify({ ok: false, error: err.message }), { status: 500 });
    }
  }
};
