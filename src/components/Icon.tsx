import { HugeiconsIcon } from '@hugeicons/react-native';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import * as H from './hugeicons.ts';

// Hugeicons, stroke rounded: soft round ends and corners, like SF Symbols, in one family across iPhone, Android and
// the web. `line` is the everyday weight, `bold` a heavier line for small or primary glyphs, `solid` a filled shape
// (a selected tab, a rating star, a dot) where filled reads differently from empty.

type Kind = 'line' | 'bold' | 'solid';
const STROKE: Record<Kind, number> = { line: 1.6, bold: 2, solid: 1.8 };

const ICONS = {
  'add': [H.PlusSignIcon, 'bold'],
  'add-circle': [H.PlusSignCircleIcon, 'bold'],
  'add-circle-outline': [H.PlusSignCircleIcon, 'line'],
  'alert-circle': [H.AlertCircleIcon, 'bold'],
  'alert-circle-outline': [H.AlertCircleIcon, 'line'],
  'analytics': [H.Analytics01Icon, 'bold'],
  'archive-outline': [H.Archive02Icon, 'line'],
  'arrow-down': [H.ArrowDown02Icon, 'bold'],
  'arrow-up': [H.ArrowUp02Icon, 'bold'],
  'arrow-forward': [H.ArrowRight02Icon, 'bold'],
  'arrow-forward-circle': [H.CircleArrowRight02Icon, 'bold'],
  'arrow-redo': [H.Redo02Icon, 'bold'],
  'arrow-redo-outline': [H.Redo02Icon, 'line'],
  'arrow-undo': [H.Undo02Icon, 'bold'],
  'arrow-undo-outline': [H.Undo02Icon, 'line'],
  'barbell-outline': [H.Dumbbell01Icon, 'line'],
  'baseball': [H.BaseballIcon, 'bold'],
  'baseball-outline': [H.BaseballIcon, 'line'],
  'bookmark-outline': [H.Bookmark02Icon, 'line'],
  'calculator': [H.Calculator01Icon, 'bold'],
  'calendar-outline': [H.Calendar03Icon, 'line'],
  'camera': [H.Camera01Icon, 'bold'],
  'camera-outline': [H.Camera01Icon, 'line'],
  'cash-outline': [H.Money03Icon, 'line'],
  'checkmark': [H.Tick02Icon, 'bold'],
  'checkmark-circle': [H.CheckmarkCircle02Icon, 'bold'],
  'chevron-back': [H.ArrowLeft01Icon, 'bold'],
  'chevron-down': [H.ArrowDown01Icon, 'bold'],
  'chevron-forward': [H.ArrowRight01Icon, 'bold'],
  'chevron-up': [H.ArrowUp01Icon, 'bold'],
  'clipboard-outline': [H.ClipboardIcon, 'line'],
  'close': [H.Cancel01Icon, 'bold'],
  'close-outline': [H.Cancel01Icon, 'line'],
  'close-circle': [H.CancelCircleIcon, 'bold'],
  'close-circle-outline': [H.CancelCircleIcon, 'line'],
  'cloud-done-outline': [H.CloudSavingDone01Icon, 'line'],
  'cloud-offline-outline': [H.CloudOffIcon, 'line'],
  'cloud-upload-outline': [H.CloudUploadIcon, 'line'],
  'color-palette-outline': [H.PaletteIcon, 'line'],
  'create': [H.PencilEdit02Icon, 'bold'],
  'create-outline': [H.PencilEdit02Icon, 'line'],
  'cricket': [H.CricketBatIcon, 'bold'],
  'crown': [H.CrownIcon, 'solid'],
  'disc': [H.DiscIcon, 'bold'],
  'disc-outline': [H.DiscIcon, 'line'],
  'document-text': [H.File02Icon, 'bold'],
  'document-text-outline': [H.File02Icon, 'line'],
  'download-outline': [H.Download04Icon, 'line'],
  'egg-outline': [H.EggIcon, 'line'],
  'ellipse': [H.CircleIcon, 'solid'],
  'ellipse-outline': [H.CircleIcon, 'line'],
  'ellipsis-horizontal': [H.MoreHorizontalIcon, 'bold'],
  'ellipsis-horizontal-circle-outline': [H.MoreHorizontalCircle01Icon, 'line'],
  'eye': [H.ViewIcon, 'bold'],
  'eye-outline': [H.ViewIcon, 'line'],
  'flag-outline': [H.Flag02Icon, 'line'],
  'flame': [H.FireIcon, 'solid'],
  'flash': [H.FlashIcon, 'solid'],
  'flash-outline': [H.FlashIcon, 'line'],
  'flask-outline': [H.FlaskConicalIcon, 'line'],
  'gavel': [H.GavelIcon, 'bold'],
  'git-compare-outline': [H.GitCompareIcon, 'line'],
  'hammer': [H.Hammer01Icon, 'bold'],
  'hammer-outline': [H.Hammer01Icon, 'line'],
  'hand-back-right': [H.HandIcon, 'bold'],
  'hand-left': [H.HandGripIcon, 'bold'],
  'hand-left-outline': [H.HandGripIcon, 'line'],
  'hand-right-outline': [H.HandIcon, 'line'],
  'help-circle': [H.HelpCircleIcon, 'bold'],
  'home': [H.Home01Icon, 'solid'],
  'home-outline': [H.Home01Icon, 'line'],
  'image': [H.Image01Icon, 'bold'],
  'image-outline': [H.Image01Icon, 'line'],
  'images-outline': [H.Album02Icon, 'line'],
  'information-circle': [H.InformationCircleIcon, 'bold'],
  'information-circle-outline': [H.InformationCircleIcon, 'line'],
  'link-outline': [H.Link01Icon, 'line'],
  'list': [H.LeftToRightListBulletIcon, 'bold'],
  'lock-closed': [H.LockIcon, 'bold'],
  'log-out-outline': [H.Logout03Icon, 'line'],
  'logo-google': [H.GoogleIcon, 'bold'],
  'mail-outline': [H.Mail01Icon, 'line'],
  'moon': [H.Moon02Icon, 'solid'],
  'people': [H.UserGroupIcon, 'bold'],
  'people-outline': [H.UserGroupIcon, 'line'],
  'people-circle-outline': [H.UserMultiple02Icon, 'line'],
  'person': [H.UserIcon, 'bold'],
  'person-outline': [H.UserIcon, 'line'],
  'person-add': [H.UserAdd01Icon, 'bold'],
  'person-add-outline': [H.UserAdd01Icon, 'line'],
  'person-circle': [H.UserCircleIcon, 'bold'],
  'person-circle-outline': [H.UserCircleIcon, 'line'],
  'play': [H.PlayIcon, 'solid'],
  'play-forward': [H.Forward01Icon, 'bold'],
  'podium-outline': [H.PodiumIcon, 'line'],
  'push-outline': [H.Upload04Icon, 'line'],
  'radio-button-on': [H.RadioButtonIcon, 'bold'],
  'rainy-outline': [H.CloudAngledRainIcon, 'line'],
  'reorder-two': [H.DragDropVerticalIcon, 'bold'],
  'refresh': [H.Refresh01Icon, 'bold'],
  'remove': [H.MinusSignIcon, 'bold'],
  'remove-circle': [H.MinusSignCircleIcon, 'bold'],
  'remove-circle-outline': [H.MinusSignCircleIcon, 'line'],
  'repeat': [H.RepeatIcon, 'bold'],
  'ribbon': [H.Award01Icon, 'bold'],
  'ribbon-outline': [H.Award01Icon, 'line'],
  'rocket': [H.Rocket01Icon, 'bold'],
  'scale-outline': [H.BalanceScaleIcon, 'line'],
  'search': [H.Search01Icon, 'bold'],
  'settings-outline': [H.Settings02Icon, 'line'],
  'share-outline': [H.Share08Icon, 'line'],
  'share-social-outline': [H.Share01Icon, 'line'],
  'shield': [H.Shield01Icon, 'solid'],
  'shield-outline': [H.Shield01Icon, 'line'],
  'shield-checkmark': [H.SecurityCheckIcon, 'bold'],
  'shield-checkmark-outline': [H.SecurityCheckIcon, 'line'],
  'shuffle': [H.ShuffleIcon, 'bold'],
  'sparkles': [H.SparklesIcon, 'bold'],
  'speedometer': [H.DashboardSpeed01Icon, 'bold'],
  'star': [H.StarIcon, 'solid'],
  'star-outline': [H.StarIcon, 'line'],
  'star-four-points': [H.SparklesIcon, 'solid'],
  'stats-chart': [H.ChartHistogramIcon, 'bold'],
  'stats-chart-outline': [H.ChartHistogramIcon, 'line'],
  'sword-cross': [H.SwordsIcon, 'bold'],
  'sunny': [H.Sun03Icon, 'bold'],
  'swap-horizontal': [H.ArrowDataTransferHorizontalIcon, 'bold'],
  'swap-vertical': [H.ArrowDataTransferVerticalIcon, 'bold'],
  'sync-outline': [H.ArrowReloadHorizontalIcon, 'line'],
  'tennisball': [H.TennisBallIcon, 'bold'],
  'tennisball-outline': [H.TennisBallIcon, 'line'],
  'thermometer-outline': [H.ThermometerIcon, 'line'],
  'time-outline': [H.Clock01Icon, 'line'],
  'timer': [H.Timer02Icon, 'bold'],
  'trash-outline': [H.Delete02Icon, 'line'],
  'trending-up': [H.TrendingUpIcon, 'bold'],
  'trophy': [H.ChampionIcon, 'bold'],
  'trophy-outline': [H.ChampionIcon, 'line'],
  'walk': [H.WalkingIcon, 'bold'],
  'warning': [H.Alert02Icon, 'bold'],
  'warning-outline': [H.Alert02Icon, 'line'],
} satisfies Record<string, [(typeof H)[keyof typeof H], Kind]>;

export type IconName = keyof typeof ICONS;

/** An icon by name, at a size and colour; `weight` overrides the table's line, bold or solid. */
export function Icon({ name, size = 20, color, weight, style, accessibilityLabel }: { name: IconName; size?: number; color?: string; weight?: Kind; style?: StyleProp<ViewStyle>; accessibilityLabel?: string }) {
  const [drawing, kind] = ICONS[name];
  const k = weight ?? kind;
  const svg = (
    <HugeiconsIcon
      icon={drawing}
      size={size}
      color={color}
      strokeWidth={STROKE[k]}
      {...(k === 'solid' ? { fill: color } : null)}
      style={accessibilityLabel ? undefined : style}
    />
  );
  // A labelled icon is read out as an image; an unlabelled one is decoration beside its words.
  return accessibilityLabel ? (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} style={style}>
      {svg}
    </View>
  ) : (
    svg
  );
}
