// Public privacy policy for Hellfire Auctions (no login required).
export const meta = () => [{ title: "Privacy Policy | Hellfire Auctions" }];

const S = {
  page: { maxWidth: 820, margin: "0 auto", padding: "40px 22px 60px", fontFamily: "Arial, Helvetica, sans-serif", color: "#1c1c1c", lineHeight: 1.6 },
  hero: { background: "linear-gradient(90deg,#1a0000,#7a0000,#ff3b30)", color: "#fff", borderRadius: 16, padding: "28px 26px", marginBottom: 28 },
  h2: { fontSize: 20, marginTop: 30, marginBottom: 8, color: "#7a0000" },
};

export default function Privacy() {
  return (
    <main style={S.page}>
      <div style={S.hero}>
        <div style={{ fontSize: 13, letterSpacing: "0.12em", textTransform: "uppercase", color: "#ffd60a", fontWeight: 700 }}>Hellfire Auctions</div>
        <h1 style={{ margin: "6px 0 4px", fontSize: 32 }}>Privacy Policy</h1>
        <div>Effective December 29, 2026</div>
      </div>

      <p>
        Hellfire Auctions (&ldquo;the App&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;) is a Shopify app that lets merchants run timed auctions, and live sales at set prices (&ldquo;Live Drops&rdquo;, currently in beta), in their Shopify stores. This policy explains what information the App collects, why, how it is used,
        who it is shared with, and how it is deleted.
      </p>

      <h2 style={S.h2}>1. Information we collect from merchants</h2>
      <p>When a merchant installs the App, Shopify gives us access to certain store data. We store or use:</p>
      <ul>
        <li>The store&rsquo;s Shopify domain and the access credentials Shopify issues to the App, so the App can work in that store.</li>
        <li>Auction details the merchant enters: title, description, image, starting bid, reserve price, start and end times.</li>
        <li>Product information for auction items the App creates in the store.</li>
        <li>Live Drops show details the merchant enters: the show&rsquo;s title, an optional video link, and each item&rsquo;s name, photo, price and quantity. For each item the App creates a hidden product in the store, so shoppers&rsquo; invoices contain real items.</li>
        <li>The store&rsquo;s name, time zone and contact email, read from Shopify when needed to display times and to set the reply-to address on bidder emails.</li>
        <li>The store&rsquo;s Hellfire Auctions plan. Payments are handled entirely by Shopify; we never see card details.</li>
      </ul>

      <h2 style={S.h2}>2. Information we collect about bidders (the merchant&rsquo;s customers)</h2>
      <ul>
        <li>The bidder&rsquo;s Shopify customer ID, their bid amounts, their maximum bid, and the time of each bid.</li>
        <li>
          The bidder&rsquo;s email address and first name are read from Shopify only at the moment we send an auction email
          (an &ldquo;outbid&rdquo; notice or a &ldquo;1 hour left&rdquo; reminder). We do not store email addresses for auctions. The two optional features that do are listed below.
        </li>
        <li>A record that a notice was sent (customer ID, auction, notice type and time), so nobody receives the same notice twice.</li>
        <li>The bidder&rsquo;s preferred language (for example Spanish), read from their Shopify customer account when we send an email so the email is in their language. We do not store it.</li>
        <li>A record of each unpaid sale (customer ID and auction). If a winner does not pay within the payment window, the merchant can see how many unpaid sales that bidder has, and can choose to have the App block bidders who reach a limit the merchant sets. These records are deleted with the customer&rsquo;s other data.</li>
        <li>Only in stores that turn on Live Carts: what is in a shopper&rsquo;s cart (items, quantities and total), when it changed, whether it was bought, and, when the shopper is signed in or has started checking out, their customer ID, name and email. Only the merchant sees this. It is deleted automatically after 2 weeks.</li>
        <li>Only in stores that turn on Rewards: a record for each member with their customer ID, name, email, points, tier, money spent in the store, referral code, birthday if they choose to save it (month and day only), and a history of points earned and spent. To give points, the App reads each order when it is paid or refunded. The merchant can see and download these records.</li>
        <li>Only in stores that turn on the prize wheel: for each new customer who earns a spin, their customer ID, name, email, first order number and the prize they won. Only the merchant sees this.</li>
        <li>Only in stores that run a giveaway with the App: for each shopper who enters, their customer ID, first name and last initial, and when they entered. The first name and last initial are shown to other shoppers in the game. A winner&rsquo;s email address is read from Shopify to tell them they won and is not stored.</li>
          <li>Totals only, such as &ldquo;7 bidders&rdquo; and &ldquo;12 watching&rdquo;, are shown to shoppers on an auction. Names are never shown.</li>
        <li>When an auction ends, the winner&rsquo;s Shopify customer ID is used to create a Shopify draft order and invoice in the merchant&rsquo;s store.</li>
        <li>In a Live Drops show: the shopper&rsquo;s Shopify customer ID, each item they claim (the item, quantity and time), and whether their combined invoice was sent and paid. When the show ends, the customer ID is used to create one Shopify draft order and invoice for everything that shopper claimed. As with auctions, we do not store email addresses. An unpaid Live Drops invoice counts as an unpaid sale, in the same way as an unpaid auction.</li>
      </ul>
      <p>Bidders must be signed in to the merchant&rsquo;s store to bid, and shoppers must be signed in to claim items in a Live Drops show. Other shoppers only ever see bidders as an anonymous label such as &ldquo;Bidder #1234&rdquo;, and claims are never shown with a name.</p>

      <h2 style={S.h2}>3. How we use information</h2>
      <ul>
        <li>To run auctions: accept and validate bids, calculate prices, show live bids and countdowns, and end auctions on time.</li>
        <li>To invoice auction winners through Shopify.</li>
        <li>To run Live Drops shows: accept claims first-come, keep each item&rsquo;s remaining count accurate, keep the store&rsquo;s stock right, and invoice each shopper once for everything they claimed.</li>
        <li>To email bidders about auctions they bid on or watch (outbid notices, reminders, results, and winner and payment notices).</li>
        <li>To record unpaid sales, so merchants can offer an item to the next bidder or block repeat non-payers.</li>
        <li>To run Rewards in stores that turn it on: give points, keep tiers, pay referral and birthday points, add store credit when a member trades points in, and email members about their points.</li>
        <li>To enforce plan limits and keep the service secure and working.</li>
      </ul>
      <p>We do not sell personal information, use it for advertising, or build profiles of shoppers. The App&rsquo;s storefront code sets no tracking cookies.</p>

      <h2 style={S.h2}>4. Who we share information with</h2>
      <p>We share information only with service providers needed to run the App:</p>
      <ul>
        <li><strong>Shopify</strong> &mdash; the platform the App runs on, including billing.</li>
        <li><strong>Render</strong> &mdash; hosts the App&rsquo;s servers.</li>
        <li><strong>Neon</strong> &mdash; hosts the App&rsquo;s database, encrypted at rest and in transit.</li>
        <li><strong>Resend</strong> &mdash; delivers auction emails to bidders.</li>
        <li><strong>Cloudflare</strong> &mdash; carries live video, only when a merchant goes live with built-in video in Live Drops. The video is streamed live and is not recorded or stored by us.</li>
      </ul>
      <p>Built-in video is part of the Inferno plan and is used only when a host chooses to go live. When a host uses it, their browser asks permission to use the camera and microphone, which are used only while they are live.</p>
      <p>We may also disclose information if required by law.</p>

      <h2 style={S.h2}>5. Retention and deletion</h2>
      <ul>
        <li>When a merchant uninstalls the App, their store&rsquo;s access credentials are removed right away and their open auctions and live shows are stopped.</li>
        <li>When Shopify sends the store data-erasure request (about 48 hours after uninstall), we delete that store&rsquo;s auctions, bids, notice records, Live Drops shows, items, claims and invoice records, settings, calendar, Live Carts, giveaways, Rewards records and plan record.</li>
        <li>When Shopify sends a customer data-erasure request, we delete that customer&rsquo;s bids, Live Drops claims and invoice records, and notice records, remove them as a recorded winner, remove their name and details from Live Carts and giveaways, and delete their Rewards record.</li>
        <li>Auction and Live Drops records, including bids, claims and notice records, are also deleted automatically 24 months after the auction or show ends. Giveaways and their entries are deleted automatically 12 months after the game.</li>
        <li>Encrypted weekly backups are kept for up to 30 days, so a record erased on request can remain in a backup for that long.</li>
        <li>Each bidder's choices about optional emails (outbid alerts, reminders, results) are stored so we respect them, and are deleted with the rest of their data.</li>
        <li>We respond to customer data requests that Shopify forwards to us.</li>
      </ul>

      <h2 style={S.h2}>6. Your rights</h2>
      <p>
        Depending on where you live, you may have the right to access, correct or delete your personal information. Shoppers should
        contact the store where they bid; merchants and shoppers can also contact us directly using the details below.
      </p>

      <h2 style={S.h2}>7. Security</h2>
      <p>Data is sent over encrypted connections, stored in a private database that blocks outside access, and every storefront request is verified by Shopify&rsquo;s signature before it is processed.</p>

      <h2 style={S.h2}>8. Children</h2>
      <p>The App is not directed at children under 16, and we do not knowingly collect their information.</p>

      <h2 style={S.h2}>9. Changes</h2>
      <p>We may update this policy. The effective date above shows when it last changed.</p>

      <h2 style={S.h2}>10. Contact</h2>
      <p>
        Hellfire Auctions &mdash; <a href="mailto:support@hellfireauctions.com" style={{ color: "#c2410c" }}>support@hellfireauctions.com</a>
      </p>
    </main>
  );
}
