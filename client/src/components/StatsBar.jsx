// StatsBar.jsx
// The row of numbers at the top of the dashboard.

export default function StatsBar({ stats }) {
  if (stats === null) {
    return null;
  }

  const statTiles = [
    { label: 'Total tracked', value: stats.totalApplications },
    { label: 'Applied', value: stats.appliedCount },
    { label: 'Response rate', value: `${stats.responseRatePercent}%` },
    { label: 'Interviewing', value: stats.countsByStatus['Interviewing'] },
    { label: 'Offers', value: stats.countsByStatus['Offer'] },
    {
      label: 'Follow-ups due',
      value: stats.followUpsDueCount,
      isHighlighted: stats.followUpsDueCount > 0,
    },
  ];

  return (
    <section className="stats-bar" aria-label="Your stats">
      {statTiles.map((tile) => (
        <div key={tile.label} className={tile.isHighlighted ? 'stat-tile stat-tile-alert' : 'stat-tile'}>
          <span className="stat-value">{tile.value}</span>
          <span className="stat-label">{tile.label}</span>
        </div>
      ))}
    </section>
  );
}
