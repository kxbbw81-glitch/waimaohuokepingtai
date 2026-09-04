export function LockedPage({ title, kicker, copy, onLocked }) {
  return (
    <section className="lockedView">
      <div className="lockedOutline">
        <p className="eyebrow">{kicker}</p>
        <h2>{title}</h2>
        <p>{copy}</p>
        <button className="primaryButton" onClick={() => onLocked(title)} type="button">查看正式版说明</button>
      </div>
    </section>
  );
}
