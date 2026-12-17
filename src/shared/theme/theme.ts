import { StyleSheet } from 'react-native';

export const theme = {
  colors: {
    primary: '#2458CE', primarySoft: '#EAF0FF', primaryLine: '#BCCDF3', primaryTint: '#F3F6FE', quotaTrack: '#CEDBFC', background: '#F4F6FA',
    surface: '#FFFFFF', text: '#19253B', muted: '#56657B', border: '#DCE3EF',
    danger: '#B42318', dangerSoft: '#FFF0ED', dangerLine: '#F1C2BB', success: '#167247', successSoft: '#E0F5EA', successLine: '#B5DFC7',
    // Diproses amber, reused for the "cannot be undone" caution on the admin confirm sheet.
    caution: '#805000', cautionSoft: '#FFF3D6', neutralSoft: '#EDF0F5',
    // Ink as a surface: admin snackbar and the selected queue filter. The snackbar action reads in a light blue on it.
    inverse: '#19253B', onInverse: '#FFFFFF', onInverseAction: '#A9C2FF',
    // Dims the screen behind a dialog: Ink at 50%.
    scrim: 'rgba(25, 37, 59, 0.5)',
  },
  spacing: { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 },
  fontSize: { caption: 13, body: 16, subtitle: 19, title: 26, display: 32 },
  radius: { sm: 10, md: 16, lg: 24 },
};

export const ui = StyleSheet.create({
  card: { backgroundColor: theme.colors.surface, borderRadius: theme.radius.md, padding: theme.spacing.lg, borderWidth: 1, borderColor: theme.colors.border, gap: theme.spacing.md },
  title: { fontSize: theme.fontSize.title, fontWeight: '700', color: theme.colors.text },
  subtitle: { fontSize: theme.fontSize.subtitle, fontWeight: '700', color: theme.colors.text },
  body: { fontSize: theme.fontSize.body, color: theme.colors.text, lineHeight: 24 },
  muted: { fontSize: theme.fontSize.caption, color: theme.colors.muted, lineHeight: 20 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.md },
  section: { gap: theme.spacing.md },
  error: { color: theme.colors.danger, backgroundColor: theme.colors.dangerSoft, padding: theme.spacing.md, borderRadius: theme.radius.sm, fontSize: theme.fontSize.body, lineHeight: 23 },
});
