import type { SizeChart } from '@/lib/services/catalogue.service';

export function SizeChartPreview({
  chart,
}: {
  chart: Pick<SizeChart, 'audience' | 'dimensionsMatrix'>;
}) {
  const { columns, rows, notes } = chart.dimensionsMatrix;
  return (
    <>
      <div className="veyora-size-chart" role="region" aria-label="Size measurements" tabIndex={0}>
        <table>
          <caption>{chart.audience.toLowerCase()} measurements</caption>
          <thead>
            <tr>
              <th scope="col">Size</th>
              {columns.map((column) => (
                <th key={column.key} scope="col">
                  {column.label.en} ({column.unit === 'CM' ? 'cm' : 'in'})
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.size}>
                <th scope="row">{row.size}</th>
                {columns.map((column) => (
                  <td key={column.key}>{row.values[column.key] ?? '—'}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {notes?.en && <p className="veyora-size-chart-note">{notes.en}</p>}
    </>
  );
}
