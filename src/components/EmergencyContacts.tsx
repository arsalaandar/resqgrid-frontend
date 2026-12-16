const SERVICES = [
  { num: "112", name: "Emergency helpline", note: "Police, fire and ambulance. Free, 24 hours." },
  { num: "108", name: "Medical ambulance", note: "" },
  { num: "101", name: "Fire and rescue", note: "" },
  { num: "100", name: "Police", note: "" },
];

export function EmergencyContacts() {
  return (
    <section className="emerg" id="emergency-contacts" aria-labelledby="emerg-h">
      <h2 id="emerg-h" className="emerg-title">
        Emergency contacts
      </h2>
      <ul className="emerg-services">
        {SERVICES.map((s) => (
          <li key={s.num}>
            <a className="emerg-num" href={`tel:${s.num}`} aria-label={`Call ${s.name} on ${s.num}`}>
              {s.num}
            </a>
            <span>
              <b>{s.name}</b>
              {s.note && <small>{s.note}</small>}
            </span>
          </li>
        ))}
      </ul>
      <p className="emerg-note">
        For road closures and traffic movement, use the <a href="#traffic-control-units">traffic control unit numbers</a>{" "}
        above.
      </p>
    </section>
  );
}