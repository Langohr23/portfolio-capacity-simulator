import React, { useMemo, useState } from 'react';
import {
  formatNumberDE,
  formatPct,
  formatPeakPct,
  formatPt
} from '../utils/formatters';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  LabelList,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { AlertCircle, ChevronDown, ChevronUp, HelpCircle, Wand2 } from 'lucide-react';
import {
  DEFAULT_LAYERS,
  LayerConfig,
  LayerMixItem,
  MonthlyCapacityPoint,
  ScenarioView,
  resolveLayerConfig
} from '../types/portfolio';

interface CapacityChartProps {
  data: MonthlyCapacityPoint[];
  layers?: LayerConfig[];
  layerMix?: LayerMixItem[];
  scenarioView: ScenarioView;
  scopeLabel: string;
  hasChanges: boolean;
  compareScenarioLabel?: string | null;
  compareScenarioColor?: string;
  collapsible?: boolean;
  onSelectMonth?: (monthKey: string) => void;
  onOpenAutoLevel?: () => void;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: MonthlyCapacityPoint }>;
  layers: LayerConfig[];
  scenarioView: ScenarioView;
  compareScenarioLabel?: string | null;
  clickable?: boolean;
}

const CustomChartTooltip: React.FC<CustomTooltipProps> = ({
  active,
  payload,
  layers,
  scenarioView,
  compareScenarioLabel,
  clickable = false
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;

  return (
    <div className="bg-white/95 backdrop-blur-sm border border-slate-200 rounded-xl shadow-lg p-3.5 min-w-[230px] text-xs">
      <div className="flex items-center justify-between gap-4 pb-2 mb-2 border-b border-slate-100">
        <span className="font-bold text-slate-900 text-sm">{point.label}</span>
        <span
          className={`px-2 py-0.5 rounded-full font-semibold tabular-nums ${
            point.isOverloaded
              ? 'bg-red-100 text-red-700'
              : point.utilizationPct >= 80
              ? 'bg-amber-100 text-amber-800'
              : 'bg-emerald-100 text-emerald-700'
          }`}
        >
          {formatPeakPct(point.utilizationPct)} Auslastung
        </span>
      </div>

      <div className="space-y-1.5">
        {layers.map((layer) => {
          const val = point.layerDemands[layer.id] ?? 0;
          return (
            <div key={layer.id} className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 text-slate-600">
                <span
                  className="w-2.5 h-2.5 rounded-sm inline-block shrink-0"
                  style={{ backgroundColor: layer.color }}
                />
                <span>{layer.shortLabel}</span>
              </div>
              <span className="font-semibold text-slate-800 tabular-nums">
                {formatPt(val, { fixed: true })}
              </span>
            </div>
          );
        })}
      </div>

      <div className="mt-2.5 pt-2 border-t border-slate-100 space-y-1 tabular-nums">
        <div className="flex items-center justify-between font-bold text-slate-900">
          <span>Gesamtbedarf</span>
          <span>{formatPt(point.totalDemand, { fixed: true })}</span>
        </div>
        <div className="flex items-center justify-between text-slate-600">
          <span>Projekt-Kapazität</span>
          <span>{formatPt(point.netCapacity, { fixed: true })}</span>
        </div>
        {(point.vacationPt ?? 0) > 0 && (
          <div className="flex items-center justify-between text-sky-700 font-medium">
            <span>Urlaube / Abwesenheiten</span>
            <span>−{formatPt(point.vacationPt ?? 0, { fixed: true })}</span>
          </div>
        )}
        {scenarioView === 'simulated' &&
          point.originalTotalDemand !== undefined &&
          Math.abs(point.originalTotalDemand - point.totalDemand) > 0.1 && (
            <div className="flex items-center justify-between text-slate-400">
              <span>Original</span>
              <span>{formatPt(point.originalTotalDemand, { fixed: true })}</span>
            </div>
          )}
        {compareScenarioLabel && point.compareTotalDemand !== undefined && (
          <div className="flex items-center justify-between text-violet-700 font-medium">
            <span>{compareScenarioLabel}</span>
            <span>{formatPt(point.compareTotalDemand, { fixed: true })}</span>
          </div>
        )}
        {point.isOverloaded && (
          <div className="mt-1 pt-1 border-t border-red-100 flex items-center justify-between text-red-600 font-semibold">
            <span>Überlastung</span>
            <span>+{formatPt(point.overloadDelta, { fixed: true })}</span>
          </div>
        )}
        {clickable && (
          <div className="mt-1.5 pt-1.5 border-t border-slate-100 text-[10px] font-semibold text-blue-600">
            Klicken für Engpass-Details →
          </div>
        )}
      </div>
    </div>
  );
};

export const CapacityChart: React.FC<CapacityChartProps> = ({
  data,
  layers = DEFAULT_LAYERS,
  layerMix,
  scenarioView,
  scopeLabel,
  hasChanges,
  compareScenarioLabel,
  compareScenarioColor = '#7c3aed',
  collapsible = false,
  onSelectMonth,
  onOpenAutoLevel
}) => {
  const [showOriginalLine, setShowOriginalLine] = useState(true);
  const [showCompareLine, setShowCompareLine] = useState(true);
  const [collapsed, setCollapsed] = useState(false);
  const [compactHeight, setCompactHeight] = useState(true);

  const effectiveLayers = useMemo(() => {
    const result: LayerConfig[] = [...layers];
    const known = new Set(layers.map((l) => l.id));
    data.forEach((d) => {
      Object.keys(d.layerDemands || {}).forEach((id) => {
        if (!known.has(id)) {
          known.add(id);
          result.push(resolveLayerConfig(id, layers));
        }
      });
    });
    return result;
  }, [layers, data]);

  const netCapacity = data[0]?.netCapacity ?? 0;
  const capacityRange = useMemo(() => {
    if (data.length === 0) return { min: 0, max: 0, varies: false };
    let min = data[0].netCapacity;
    let max = data[0].netCapacity;
    data.forEach((d) => {
      if (d.netCapacity < min) min = d.netCapacity;
      if (d.netCapacity > max) max = d.netCapacity;
    });
    return { min, max, varies: Math.abs(max - min) > 0.05 };
  }, [data]);
  const hasVacationsInSeries = useMemo(
    () => data.some((d) => (d.vacationPt ?? 0) > 0),
    [data]
  );
  const overloadedMonths = useMemo(
    () => data.filter((d) => d.isOverloaded),
    [data]
  );

  const mixByLayerId = useMemo(() => {
    const map = new Map<string, LayerMixItem>();
    (layerMix || []).forEach((item) => map.set(item.layer.id, item));
    return map;
  }, [layerMix]);

  // Use safe synthetic keys for Recharts so layer IDs with "/" or spaces stack cleanly
  const chartData = useMemo(
    () =>
      data.map((d) => {
        const dynamicKeys: Record<string, number> = {};
        effectiveLayers.forEach((l, idx) => {
          dynamicKeys[`__layer_${idx}`] = d.layerDemands?.[l.id] ?? 0;
        });
        return {
          ...d,
          ...dynamicKeys,
          overloadAnchor: 0
        };
      }),
    [data, effectiveLayers]
  );

  const maxY = useMemo(() => {
    const maxDemand = data.reduce(
      (max, d) =>
        Math.max(
          max,
          d.totalDemand,
          d.originalTotalDemand ?? 0,
          d.compareTotalDemand ?? 0,
          d.netCapacity
        ),
      0
    );
    return Math.ceil(Math.max(maxDemand, netCapacity) * 1.18) || 100;
  }, [data, netCapacity]);

  return (
    <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 sm:p-5">
      {/* Chart Header */}
      <div className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 ${collapsed ? '' : 'mb-2.5'}`}>
        <div className="flex items-center gap-2 flex-wrap">
          <h2 className="text-base font-bold text-slate-900">
            Monatliche Kapazitätsauslastung
          </h2>
          <span
            className="text-slate-400 hover:text-slate-600 cursor-help"
            title={`Werktags-Verteilung (Mo–Fr inkl. Feiertage) aktiver Projekte nach Portfolio-Layer, Aufwandsprofil und Monats-Feinplanung (${
              scenarioView === 'original' ? 'Original' : 'Simuliertes Szenario'
            })`}
          >
            <HelpCircle className="w-4 h-4" />
          </span>
          <span className="text-xs px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium">
            {scopeLabel} · Projekt{' '}
            <span className="tabular-nums font-semibold">
              {capacityRange.varies
                ? `${formatNumberDE(capacityRange.min)}–${formatPt(
                    capacityRange.max
                  )}`
                : formatPt(netCapacity)}
            </span>
            /Mon.
          </span>
          {capacityRange.varies ? (
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-semibold">
              {hasVacationsInSeries
                ? 'Variable Kapazität (Urlaube / Eintritt / Vertrag / Overrides)'
                : 'Veränderliche Kapazität (Eintritt / Vertrag / Overrides)'}
            </span>
          ) : hasVacationsInSeries ? (
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-800 font-semibold">
              Urlaube berücksichtigt
            </span>
          ) : null}
          {!collapsed && onSelectMonth && (
            <span className="text-[11px] text-slate-400">
              Klick auf Balken oder Chip öffnet Monats-Details
            </span>
          )}
          {collapsed && overloadedMonths.length > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-700 text-[11px] font-semibold">
              <AlertCircle className="w-3 h-3" />
              {overloadedMonths.length} überlastet
            </span>
          )}
        </div>

        {/* Legend, Toggles & Collapse */}
        <div className="flex flex-wrap items-center gap-2.5">
          {!collapsed && scenarioView === 'simulated' && hasChanges && (
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1">
              <input
                type="checkbox"
                checked={showOriginalLine}
                onChange={(e) => setShowOriginalLine(e.target.checked)}
                className="rounded border-slate-300 text-slate-700 focus:ring-0"
              />
              Original-Linie
            </label>
          )}
          {!collapsed && compareScenarioLabel && (
            <label className="inline-flex items-center gap-1.5 text-xs text-violet-800 cursor-pointer select-none bg-violet-50 border border-violet-200 rounded-lg px-2.5 py-1 font-medium">
              <input
                type="checkbox"
                checked={showCompareLine}
                onChange={(e) => setShowCompareLine(e.target.checked)}
                className="rounded border-violet-300 text-violet-700 focus:ring-0"
              />
              Vergleich: {compareScenarioLabel}
            </label>
          )}
          {!collapsed && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              {effectiveLayers.map((layer) => {
                const mixItem = mixByLayerId.get(layer.id);
                return (
                  <div
                    key={layer.id}
                    className="flex items-center gap-1.5 text-slate-600"
                    title={
                      mixItem
                        ? `${layer.label}: ${mixItem.effortDays} PT (${mixItem.sharePct}%, ${mixItem.projectsCount} Projekte)`
                        : layer.label
                    }
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-sm inline-block shrink-0"
                      style={{ backgroundColor: layer.color }}
                    />
                    <span>{layer.shortLabel}</span>
                    {mixItem && (
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {formatPct(mixItem.sharePct, 1)}
                      </span>
                    )}
                  </div>
                );
              })}
              {capacityRange.varies && (
                <div className="flex items-center gap-1.5 text-red-700 font-medium">
                  <span className="w-3 border-t-2 border-dashed border-red-600 inline-block shrink-0" />
                  <span>Projekt-Kapazität</span>
                </div>
              )}
            </div>
          )}
          {collapsible && (
            <div className="inline-flex items-center gap-1 shrink-0">
              {!collapsed && (
                <button
                  type="button"
                  onClick={() => setCompactHeight((v) => !v)}
                  className="px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-600 transition-colors"
                  title="Chart-Höhe umschalten"
                >
                  {compactHeight ? 'Groß' : 'Kompakt'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setCollapsed((v) => !v)}
                className="p-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-500"
                title={collapsed ? 'Chart ausklappen' : 'Chart einklappen'}
                aria-label={collapsed ? 'Chart ausklappen' : 'Chart einklappen'}
              >
                {collapsed ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronUp className="w-4 h-4" />
                )}
              </button>
            </div>
          )}
        </div>
      </div>

      {!collapsed && (
        <>

      {/* Slim Portfolio Mix Progress Bar (percentages shown in legend above) */}
      {layerMix && layerMix.length > 0 && (
        <div className="mb-3 h-1.5 w-full rounded-full overflow-hidden flex bg-slate-100">
          {layerMix.map((item) => (
            <div
              key={item.layer.id}
              style={{
                width: `${item.sharePct}%`,
                backgroundColor: item.layer.color
              }}
              title={`${item.layer.label}: ${item.effortDays} PT (${item.sharePct}%, ${item.projectsCount} Projekte)`}
            />
          ))}
        </div>
      )}

      {/* Compact Single-Line Overload Warning Banner */}
      {overloadedMonths.length > 0 && (
        <div className="mb-3 px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 flex items-center gap-2 text-xs text-red-800 overflow-x-auto">
          <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
          <span className="font-semibold shrink-0">
            Überlast (&gt;100%) in {overloadedMonths.length}{' '}
            {overloadedMonths.length === 1 ? 'Monat' : 'Monaten'}:
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            {overloadedMonths.slice(0, 6).map((m) =>
              onSelectMonth ? (
                <button
                  key={m.monthKey}
                  type="button"
                  onClick={() => onSelectMonth(m.monthKey)}
                  className="inline-flex items-center px-1.5 py-0.5 rounded bg-red-100 hover:bg-red-200 text-red-800 text-[11px] font-semibold tabular-nums transition-colors"
                  title={`Engpass-Details für ${m.label} öffnen`}
                >
                  {m.label} ({formatPeakPct(m.utilizationPct)})
                </button>
              ) : (
                <span
                  key={m.monthKey}
                  className="inline-flex items-center px-1.5 py-0.5 rounded bg-red-100 text-red-800 text-[11px] font-semibold tabular-nums"
                >
                  {m.label} ({formatPeakPct(m.utilizationPct)})
                </span>
              )
            )}
            {overloadedMonths.length > 6 && (
              <span className="text-[11px] font-semibold text-red-700 tabular-nums">
                +{overloadedMonths.length - 6} weitere
              </span>
            )}
          </div>
          {scenarioView === 'simulated' && onOpenAutoLevel && (
            <button
              type="button"
              onClick={onOpenAutoLevel}
              className="ml-auto shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white hover:bg-red-100 border border-red-300 text-red-800 text-[11px] font-semibold shadow-sm transition-colors"
              title="Regelbasierten Engpass-Assistenten mit Vorschau öffnen"
            >
              <Wand2 className="w-3.5 h-3.5" />
              Engpass-Assistent
            </button>
          )}
        </div>
      )}

      {/* Recharts Visualization */}
      <div
        className={`w-full ${
          collapsible && compactHeight ? 'h-[245px]' : 'h-[340px]'
        }`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={chartData}
            margin={{ top: 24, right: 16, left: 0, bottom: 4 }}
            className={onSelectMonth ? 'cursor-pointer' : undefined}
            onClick={(state) => {
              if (!onSelectMonth || !state) return;
              const idx = state.activeTooltipIndex;
              if (typeof idx === 'number' && chartData[idx]) {
                onSelectMonth(chartData[idx].monthKey);
              }
            }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              vertical={false}
              stroke="#e2e8f0"
            />

            {overloadedMonths.map((m) => (
              <ReferenceArea
                key={`over-${m.monthKey}`}
                x1={m.label}
                x2={m.label}
                fill="#fee2e2"
                fillOpacity={0.6}
                ifOverflow="extendDomain"
              />
            ))}

            <XAxis
              dataKey="label"
              tick={{ fill: '#475569', fontSize: 11 }}
              axisLine={{ stroke: '#cbd5e1' }}
              tickLine={false}
            />
            <YAxis
              domain={[0, maxY]}
              tick={{ fill: '#475569', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              unit=" PT"
              width={58}
            />

            <Tooltip
              content={
                <CustomChartTooltip
                  layers={effectiveLayers}
                  scenarioView={scenarioView}
                  compareScenarioLabel={compareScenarioLabel}
                  clickable={Boolean(onSelectMonth)}
                />
              }
              cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
            />

            {!capacityRange.varies && netCapacity > 0 && (
              <ReferenceLine
                y={netCapacity}
                stroke="#dc2626"
                strokeWidth={2}
                strokeDasharray="5 4"
                label={{
                  value: `Projekt-Kapazität: ${formatPt(netCapacity)}`,
                  position: 'insideTopRight',
                  fill: '#b91c1c',
                  fontSize: 11,
                  fontWeight: 600
                }}
              />
            )}

            {capacityRange.varies && (
              <Line
                type="stepAfter"
                dataKey="netCapacity"
                name="Projekt-Kapazität"
                stroke="#dc2626"
                strokeWidth={2}
                strokeDasharray="5 4"
                dot={{ r: 2, fill: '#dc2626' }}
                activeDot={{ r: 4 }}
                isAnimationActive={false}
              />
            )}

            {effectiveLayers.map((layer, idx) => (
              <Bar
                key={layer.id}
                dataKey={`__layer_${idx}`}
                stackId="demand"
                fill={layer.color}
                maxBarSize={44}
                radius={
                  idx === effectiveLayers.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]
                }
              />
            ))}

            {/* Zero-height top stack bar solely for crisp overload % badges above any layer */}
            <Bar
              dataKey="overloadAnchor"
              stackId="demand"
              fill="transparent"
              maxBarSize={44}
              isAnimationActive={false}
            >
              <LabelList
                dataKey="utilizationPct"
                position="top"
                content={(props: {
                  x?: number | string;
                  y?: number | string;
                  width?: number | string;
                  index?: number;
                }) => {
                  const idx = props.index;
                  if (idx === undefined || !chartData[idx]?.isOverloaded) {
                    return null;
                  }
                  const x = Number(props.x ?? 0);
                  const y = Number(props.y ?? 0);
                  const width = Number(props.width ?? 0);
                  const pct = chartData[idx].utilizationPct;
                  const labelText = pct >= 999 ? '>999%' : `${pct}%`;

                  return (
                    <g transform={`translate(${x + width / 2}, ${Math.max(12, y - 8)})`}>
                      <rect
                        x={-22}
                        y={-12}
                        width={44}
                        height={16}
                        rx={8}
                        fill="#dc2626"
                      />
                      <text
                        x={0}
                        y={-1}
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize={10}
                        fontWeight={700}
                      >
                        {labelText}
                      </text>
                    </g>
                  );
                }}
              />
            </Bar>

            {scenarioView === 'simulated' && hasChanges && showOriginalLine && (
              <Line
                type="monotone"
                dataKey="originalTotalDemand"
                name="Original (CSV)"
                stroke="#64748b"
                strokeWidth={2}
                strokeDasharray="4 4"
                dot={{ r: 2.5, fill: '#64748b' }}
                activeDot={{ r: 4 }}
              />
            )}

            {compareScenarioLabel && showCompareLine && (
              <Line
                type="monotone"
                dataKey="compareTotalDemand"
                name={compareScenarioLabel}
                stroke={compareScenarioColor}
                strokeWidth={2.2}
                strokeDasharray="6 3"
                dot={{ r: 2.5, fill: compareScenarioColor }}
                activeDot={{ r: 4 }}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
        </>
      )}
    </section>
  );
};
