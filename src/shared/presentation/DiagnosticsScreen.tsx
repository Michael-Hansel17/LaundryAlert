import { useMemo, useState, useSyncExternalStore } from 'react';
import { Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Button } from '../components/Button';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { Screen } from '../components/Screen';
import { logger as appLogger, type LogEntry, type LogLevel, type Logger } from '../services/logger';
import { theme, ui } from '../theme/theme';

type Filter = 'all' | Exclude<LogLevel, 'debug'>;
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'Semua' }, { key: 'info', label: 'Info' }, { key: 'warn', label: 'Peringatan' }, { key: 'error', label: 'Error' },
];
const SHOWN = 200;
const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

// Info stays neutral: blue is reserved for what can be tapped (The One Blue Rule); only warn/error carry colour.
const LEVEL_TONE: Record<LogLevel, { bg: string; fg: string }> = {
  debug: { bg: theme.colors.neutralSoft, fg: theme.colors.muted },
  info: { bg: theme.colors.neutralSoft, fg: theme.colors.muted },
  warn: { bg: theme.colors.cautionSoft, fg: theme.colors.caution },
  error: { bg: theme.colors.dangerSoft, fg: theme.colors.danger },
};

const parse = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? null : d; };
const dayLabel = (iso: string) => { const d = parse(iso); return d ? d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Tanggal tidak diketahui'; };
const clock = (iso: string) => { const d = parse(iso); return d ? d.toLocaleTimeString('id-ID', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }) : iso; };
// Flat objects read as "key: value" lines; anything else falls back to JSON.
const describe = (data: unknown) => data && typeof data === 'object' && !Array.isArray(data)
  ? Object.entries(data as Record<string, unknown>).map(([k, v]) => `${k}: ${typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v)}`).join('\n')
  : JSON.stringify(data, null, 2);

// Runtime log viewer, reachable from the "Log" header button on every stack (also before sign-in).
export function DiagnosticsView({ logger = appLogger, share = (message: string) => Share.share({ message, title: 'Log LaundryAlert' }) }: {
  logger?: Logger; share?: (message: string) => Promise<unknown>;
}) {
  const entries = useSyncExternalStore(logger.subscribe, logger.getEntries, logger.getEntries);
  const [filter, setFilter] = useState<Filter>('all');
  const [notice, setNotice] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [deviceOpen, setDeviceOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const counts = useMemo(() => ({
    all: entries.length,
    info: entries.filter((e) => e.level === 'info').length,
    warn: entries.filter((e) => e.level === 'warn').length,
    error: entries.filter((e) => e.level === 'error').length,
  }), [entries]);
  const groups = useMemo(() => {
    const matching = filter === 'all' ? entries : entries.filter((entry) => entry.level === filter);
    const byDay: { day: string; items: LogEntry[] }[] = [];
    for (const entry of matching.slice(-SHOWN).reverse()) {
      const day = dayLabel(entry.at);
      const last = byDay[byDay.length - 1];
      if (last?.day === day) last.items.push(entry); else byDay.push({ day, items: [entry] });
    }
    return byDay;
  }, [entries, filter]);

  const context = logger.getContext();
  const version = context.versiAplikasi ?? context.appVersion;
  const platform = typeof context.platform === 'string' ? context.platform.split(' ')[0] : undefined;
  const contextEntries = Object.entries(context);

  const footer = <>
    {!!notice && <Text accessibilityLiveRegion="polite" style={[ui.muted, styles.notice]}>{notice}</Text>}
    <View style={styles.actions}>
      <View style={styles.clear}><Button title="Hapus" label="Hapus log" variant="dangerOutline" disabled={!entries.length} onPress={() => setConfirmClear(true)} /></View>
      <View style={styles.share}><Button title="Bagikan log" icon="export-variant" disabled={!entries.length} onPress={() => {
        void share(logger.exportText()).then(() => setNotice(null), () => setNotice('Log tidak dapat dibagikan dari perangkat ini.'));
      }} /></View>
    </View>
  </>;

  return <Screen dense footer={footer}>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" style={styles.filterBar} contentContainerStyle={styles.filters}>
      {FILTERS.map((item) => {
        const selected = filter === item.key;
        return <Pressable key={item.key} accessibilityRole="tab" accessibilityLabel={item.label} accessibilityHint={`${counts[item.key]} entri`} accessibilityState={{ selected }}
          onPress={() => { setFilter(item.key); setExpanded(null); }} style={[styles.chip, selected && styles.chipActive]}>
          <Text style={[styles.chipLabel, selected && styles.chipLabelActive]}>{item.label}</Text>
          <Text style={[styles.chipCount, selected && styles.chipCountActive]}>{counts[item.key]}</Text>
        </Pressable>;
      })}
    </ScrollView>

    {contextEntries.length > 0 && <View style={styles.device}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: deviceOpen }} accessibilityHint="Tampilkan detail perangkat" onPress={() => setDeviceOpen(!deviceOpen)} style={styles.deviceHead}>
        <Text style={styles.deviceTitle} numberOfLines={1}>
          Info perangkat<Text style={styles.deviceMeta}>{version !== undefined ? ` · v${String(version)}` : ''}{platform ? ` · ${platform}` : ''}</Text>
        </Text>
        <MaterialCommunityIcons name={deviceOpen ? 'chevron-up' : 'chevron-down'} size={22} color={theme.colors.muted} />
      </Pressable>
      {deviceOpen && <View style={styles.deviceBody}>
        {contextEntries.map(([key, value]) => <View key={key} style={styles.kv}>
          <Text style={styles.kvKey}>{key}</Text>
          <Text selectable style={styles.kvValue}>{String(value)}</Text>
        </View>)}
      </View>}
    </View>}

    <View style={styles.privacy}>
      <MaterialCommunityIcons name="shield-outline" size={16} color={theme.colors.muted} />
      <Text style={[ui.muted, styles.grow]}>Kata sandi, token, dan foto tidak dicatat.</Text>
    </View>

    {!groups.length ? <EmptyState title="Belum ada log" message={filter === 'all' ? 'Log akan muncul saat aplikasi dipakai.' : 'Tidak ada entri pada tingkat ini.'} />
      : groups.map((group) => <View key={group.day} style={styles.group}>
        <Text accessibilityRole="header" style={styles.day}>{group.day}</Text>
        <View style={styles.list}>
          {group.items.map((entry, index) => <LogRow key={entry.id} entry={entry} first={index === 0}
            open={expanded === entry.id} onToggle={() => setExpanded(expanded === entry.id ? null : entry.id)} />)}
        </View>
      </View>)}
    {entries.length > SHOWN && <Text style={ui.muted}>Menampilkan {SHOWN} entri terbaru. Bagikan log untuk melihat semuanya.</Text>}

    <ConfirmDialog visible={confirmClear} title="Hapus semua log?" confirmTitle="Hapus semua"
      message="Semua entri di perangkat ini akan dihapus dan tidak bisa dikembalikan. Bagikan log dulu jika masih dibutuhkan."
      onCancel={() => setConfirmClear(false)}
      onConfirm={() => { setConfirmClear(false); setExpanded(null); void logger.clear().then(() => setNotice('Log dihapus.')); }} />
  </Screen>;
}

function LogRow({ entry, first, open, onToggle }: { entry: LogEntry; first: boolean; open: boolean; onToggle: () => void }) {
  const hasData = entry.data !== undefined;
  const tone = LEVEL_TONE[entry.level];
  return <Pressable accessibilityRole="button" accessibilityState={hasData ? { expanded: open } : undefined} accessibilityHint={hasData ? 'Tampilkan detail entri' : undefined}
    disabled={!hasData} onPress={onToggle} style={({ pressed }) => [styles.row, !first && styles.rowDivider, pressed && styles.rowPressed]}>
    <View style={[styles.badge, { backgroundColor: tone.bg }]}><Text style={[styles.badgeLabel, { color: tone.fg }]}>{entry.level.toUpperCase()}</Text></View>
    <View style={styles.grow}>
      <View style={styles.rowHead}>
        <Text style={[styles.message, styles.grow]}>{entry.message}</Text>
        {hasData && <MaterialCommunityIcons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={theme.colors.muted} />}
      </View>
      <Text style={ui.muted}>{clock(entry.at)} · {entry.tag}</Text>
      {hasData && open && <Text selectable style={styles.detail}>{describe(entry.data)}</Text>}
    </View>
  </Pressable>;
}

export function DiagnosticsScreen() { return <DiagnosticsView />; }

const styles = StyleSheet.create({
  grow: { flex: 1 },
  filterBar: { flexGrow: 0, marginHorizontal: -theme.spacing.lg },
  filters: { gap: theme.spacing.sm, paddingHorizontal: theme.spacing.lg },
  chip: { minHeight: 40, paddingHorizontal: theme.spacing.lg, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, borderRadius: 999, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface },
  chipActive: { backgroundColor: theme.colors.inverse, borderColor: theme.colors.inverse },
  chipLabel: { color: theme.colors.text, fontSize: theme.fontSize.body - 1, fontWeight: '600' },
  chipLabelActive: { color: theme.colors.onInverse },
  chipCount: { color: theme.colors.muted, fontSize: theme.fontSize.caption, fontWeight: '600', fontVariant: ['tabular-nums'] },
  chipCountActive: { color: theme.colors.onInverse },
  device: { backgroundColor: theme.colors.surface, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.colors.border },
  deviceHead: { minHeight: 52, paddingHorizontal: theme.spacing.lg, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  deviceTitle: { flex: 1, fontSize: theme.fontSize.body, fontWeight: '700', color: theme.colors.text },
  deviceMeta: { fontWeight: '400', color: theme.colors.muted },
  deviceBody: { borderTopWidth: 1, borderTopColor: theme.colors.border, paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.md, gap: theme.spacing.sm },
  kv: { flexDirection: 'row', gap: theme.spacing.md },
  kvKey: { width: 112, fontSize: theme.fontSize.caption, color: theme.colors.muted, lineHeight: 20 },
  kvValue: { flex: 1, fontFamily: MONO, fontSize: theme.fontSize.caption, color: theme.colors.text, lineHeight: 20 },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, marginTop: -theme.spacing.xs },
  group: { gap: theme.spacing.sm },
  day: { fontSize: theme.fontSize.caption + 1, fontWeight: '700', color: theme.colors.muted, marginTop: theme.spacing.xs },
  list: { backgroundColor: theme.colors.surface, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.colors.border, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.md, paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.md, minHeight: 56 },
  rowDivider: { borderTopWidth: 1, borderTopColor: theme.colors.border },
  rowPressed: { backgroundColor: theme.colors.background },
  rowHead: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.sm },
  badge: { width: 64, alignItems: 'center', paddingVertical: theme.spacing.xs, borderRadius: 6, marginTop: 1 },
  badgeLabel: { fontSize: 12, fontWeight: '700', letterSpacing: 0.3 },
  message: { fontFamily: MONO, fontSize: 14, lineHeight: 21, color: theme.colors.text },
  detail: { marginTop: theme.spacing.sm, padding: theme.spacing.md, borderRadius: theme.radius.sm, backgroundColor: theme.colors.background, fontFamily: MONO, fontSize: 13, lineHeight: 20, color: theme.colors.text },
  notice: { textAlign: 'center' },
  actions: { flexDirection: 'row', gap: theme.spacing.md },
  clear: { flex: 1 },
  share: { flex: 2 },
});
