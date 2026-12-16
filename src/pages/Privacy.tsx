import { PublicChrome } from "../components/Gov";

export default function PrivacyPage() {
  return (
    <PublicChrome>
      <main className="steps" style={{ maxWidth: "72ch" }}>
        <h1>Privacy</h1>
        <p>ResQGrid is a demonstration project. This page says what it stores.</p>

        <h2>What we collect</h2>
        <ul>
          <li>Your mobile number, used for sign-in by one-time code.</li>
          <li>The incident details you enter, and the photos and voice notes you add.</li>
          <li>For each photo: the coordinates and time recorded by your device when you took it.</li>
        </ul>

        <h2>Who sees it</h2>
        <ul>
          <li>You can see your own reports.</li>
          <li>
            Officials for the district and tehsil of a report, and administrators, can see that
            report, its photos and your contact number.
          </li>
          <li>
            The public summary on the home page shows only category, tehsil, district, status and
            date.
          </li>
        </ul>

        <h2>Limits</h2>
        <p>
          The location on photos comes from your device, so it is a check, not proof. Do not use this
          service for emergencies. Call 112.
        </p>
      </main>
    </PublicChrome>
  );
}