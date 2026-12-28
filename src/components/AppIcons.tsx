import type { ComponentType } from 'react';
import {
  Archive as PhosphorArchive,
  ArrowBendUpLeft,
  ArrowClockwise,
  ArrowCounterClockwise,
  ArrowDown,
  ArrowLeft,
  ArrowSquareOut,
  At,
  Bell,
  BookmarkSimple,
  BookOpenText,
  Cake,
  CalendarBlank,
  CalendarCheck,
  CalendarDots,
  Camera,
  CaretDown,
  CaretLeft,
  CaretRight,
  CaretUp,
  ChatCircle,
  ChatTeardropText,
  Check,
  CheckCircle,
  Checks,
  ClipboardText,
  Clock,
  ClockCounterClockwise,
  DotsThree,
  DownloadSimple,
  Eye,
  EyeSlash,
  FileText,
  GearSix,
  Globe,
  Heart as PhosphorHeart,
  HighlighterCircle,
  IdentificationCard,
  ImageBroken,
  Images,
  ImageSquare,
  Info as PhosphorInfo,
  Key,
  LinkSimple,
  ListBullets,
  LockKey,
  MagnifyingGlass,
  MapPin,
  Medal,
  Microphone,
  Minus,
  Newspaper as PhosphorNewspaper,
  NotePencil,
  Palette,
  Paperclip,
  PaperPlaneTilt,
  Pause,
  PencilSimple,
  Play,
  Plus,
  Prohibit,
  PushPin,
  PushPinSlash,
  ShareFat,
  ShieldCheck,
  SignOut,
  Smiley,
  SmileySticker,
  Sparkle,
  SpinnerGap,
  SquaresFour,
  Star,
  Sun,
  Table,
  TextAlignCenter,
  TextAlignJustify,
  TextAlignLeft,
  TextAlignRight,
  TextB,
  TextIndent,
  TextItalic,
  TextT,
  Trash,
  UploadSimple,
  User,
  UserCheck,
  UserGear,
  UserMinus,
  UserPlus as PhosphorUserPlus,
  UsersThree,
  WarningCircle,
  X,
  type IconProps as PhosphorIconProps,
  type IconWeight,
} from '@phosphor-icons/react';

export interface AppIconProps extends Omit<PhosphorIconProps, 'weight'> {
  strokeWidth?: number | string;
  weight?: IconWeight;
  fill?: string;
  stroke?: string;
}

function createAppIcon(
  Icon: ComponentType<PhosphorIconProps>,
  defaultWeight: IconWeight = 'bold'
) {
  function WrappedIcon({
    strokeWidth: _strokeWidth,
    weight,
    fill,
    stroke: _stroke,
    color,
    className,
    ...rest
  }: AppIconProps) {
    const hasCustomFill = Boolean(fill && fill !== 'none');
    const inferredWeight: IconWeight =
      weight ??
      (hasCustomFill || (className && /\bfill-(?!none\b)/.test(className))
        ? 'fill'
        : defaultWeight);
    const resolvedColor =
      color ?? (hasCustomFill && fill !== 'currentColor' ? fill : undefined);
    return (
      <Icon
        weight={inferredWeight}
        color={resolvedColor}
        className={className}
        {...rest}
      />
    );
  }
  WrappedIcon.displayName = `AppIcon(${Icon.displayName ?? Icon.name ?? 'Icon'})`;
  return WrappedIcon;
}

/* ---------- Core Actions & Navigation ---------- */
export const AlertCircle = createAppIcon(WarningCircle, 'bold');
export const ArrowDownIcon = createAppIcon(ArrowDown, 'bold');
export { ArrowDownIcon as ArrowDown };
export const ArrowLeftIcon = createAppIcon(ArrowLeft, 'bold');
export { ArrowLeftIcon as ArrowLeft };
export const CheckIcon = createAppIcon(Check, 'bold');
export { CheckIcon as Check };
export const CheckCheck = createAppIcon(Checks, 'bold');
export const CheckCircle2 = createAppIcon(CheckCircle, 'bold');
export const ChevronDown = createAppIcon(CaretDown, 'bold');
export const ChevronLeft = createAppIcon(CaretLeft, 'bold');
export const ChevronRight = createAppIcon(CaretRight, 'bold');
export const ChevronUp = createAppIcon(CaretUp, 'bold');
export const Download = createAppIcon(DownloadSimple, 'bold');
export const EyeIcon = createAppIcon(Eye, 'bold');
export { EyeIcon as Eye };
export const EyeOff = createAppIcon(EyeSlash, 'bold');
export const Loader2 = createAppIcon(SpinnerGap, 'bold');
export const LogOut = createAppIcon(SignOut, 'bold');
export const MinusIcon = createAppIcon(Minus, 'bold');
export { MinusIcon as Minus };
export const MoreHorizontal = createAppIcon(DotsThree, 'bold');
export const PlusIcon = createAppIcon(Plus, 'bold');
export { PlusIcon as Plus };
export const RotateCcw = createAppIcon(ArrowCounterClockwise, 'bold');
export const RotateCw = createAppIcon(ArrowClockwise, 'bold');
export const Upload = createAppIcon(UploadSimple, 'bold');
export const XIcon = createAppIcon(X, 'bold');
export { XIcon as X };
export const Bookmark = createAppIcon(BookmarkSimple, 'bold');
export const ExternalLink = createAppIcon(ArrowSquareOut, 'bold');
export const Newspaper = createAppIcon(PhosphorNewspaper, 'bold');
export const Search = createAppIcon(MagnifyingGlass, 'bold');

/* ---------- Chat, Social & Posts ---------- */
export const Archive = createAppIcon(PhosphorArchive, 'bold');
export const AtSign = createAppIcon(At, 'bold');
export const Reply = createAppIcon(ArrowBendUpLeft, 'bold');
export const BellIcon = createAppIcon(Bell, 'bold');
export { BellIcon as Bell };
export const CameraIcon = createAppIcon(Camera, 'bold');
export { CameraIcon as Camera };
export const Image = createAppIcon(ImageSquare, 'bold');
export const ImageOff = createAppIcon(ImageBroken, 'bold');
export const ImagePlus = createAppIcon(Images, 'bold');
export const Link2 = createAppIcon(LinkSimple, 'bold');
export const MessageCircle = createAppIcon(ChatCircle, 'bold');
export const MessageSquare = createAppIcon(ChatCircle, 'bold');
export const MessageSquareText = createAppIcon(ChatTeardropText, 'bold');
export const Mic = createAppIcon(Microphone, 'bold');
export const PaperclipIcon = createAppIcon(Paperclip, 'bold');
export { PaperclipIcon as Paperclip };
export const PauseIcon = createAppIcon(Pause, 'fill');
export { PauseIcon as Pause };
export const Pencil = createAppIcon(PencilSimple, 'bold');
export const PencilLine = createAppIcon(NotePencil, 'bold');
export const Pin = createAppIcon(PushPin, 'bold');
export const PinOff = createAppIcon(PushPinSlash, 'bold');
export const PlayIcon = createAppIcon(Play, 'fill');
export { PlayIcon as Play };
export const Send = createAppIcon(PaperPlaneTilt, 'bold');
export const Share2 = createAppIcon(ShareFat, 'bold');
export const Smile = createAppIcon(Smiley, 'bold');
export const SmilePlus = createAppIcon(SmileySticker, 'bold');
export const Sparkles = createAppIcon(Sparkle, 'bold');
export const StarIcon = createAppIcon(Star, 'bold');
export { StarIcon as Star };
export const Trash2 = createAppIcon(Trash, 'bold');

/* ---------- Academic, Profile & Settings ---------- */
export const BookOpen = createAppIcon(BookOpenText, 'bold');
export const CakeIcon = createAppIcon(Cake, 'bold');
export { CakeIcon as Cake };
export const Calendar = createAppIcon(CalendarBlank, 'bold');
export const CalendarCheck2 = createAppIcon(CalendarCheck, 'bold');
export const CalendarClock = createAppIcon(CalendarDots, 'bold');
export const CalendarDays = createAppIcon(CalendarDots, 'bold');
export const ClipboardList = createAppIcon(ClipboardText, 'bold');
export const ClockIcon = createAppIcon(Clock, 'bold');
export { ClockIcon as Clock };
export const FileTextIcon = createAppIcon(FileText, 'bold');
export { FileTextIcon as FileText };
export const GlobeIcon = createAppIcon(Globe, 'bold');
export { GlobeIcon as Globe };
export const Heart = createAppIcon(PhosphorHeart, 'bold');
export const History = createAppIcon(ClockCounterClockwise, 'bold');
export const IdCard = createAppIcon(IdentificationCard, 'bold');
export const InfoIcon = createAppIcon(PhosphorInfo, 'bold');
export { InfoIcon as Info };
export const Award = createAppIcon(Medal, 'bold');
export const KeyRound = createAppIcon(Key, 'bold');
export const LayoutGrid = createAppIcon(SquaresFour, 'bold');
export const List = createAppIcon(ListBullets, 'bold');
export const Lock = createAppIcon(LockKey, 'bold');
export const MapPinIcon = createAppIcon(MapPin, 'bold');
export { MapPinIcon as MapPin };
export const PaletteIcon = createAppIcon(Palette, 'bold');
export { PaletteIcon as Palette };
export const Settings = createAppIcon(GearSix, 'bold');
export const ShieldCheckIcon = createAppIcon(ShieldCheck, 'bold');
export { ShieldCheckIcon as ShieldCheck };
export const SunIcon = createAppIcon(Sun, 'bold');
export { SunIcon as Sun };
export const UserIcon = createAppIcon(User, 'bold');
export { UserIcon as User };
export const UserCheckIcon = createAppIcon(UserCheck, 'bold');
export { UserCheckIcon as UserCheck };
export const UserCog = createAppIcon(UserGear, 'bold');
export const Ban = createAppIcon(Prohibit, 'bold');
export const UserPlus = createAppIcon(PhosphorUserPlus, 'bold');
export const UserX = createAppIcon(UserMinus, 'bold');
export const Users = createAppIcon(UsersThree, 'bold');

/* ---------- Rich Text Formatting ---------- */
export const AlignCenter = createAppIcon(TextAlignCenter, 'bold');
export const AlignJustify = createAppIcon(TextAlignJustify, 'bold');
export const AlignLeft = createAppIcon(TextAlignLeft, 'bold');
export const AlignRight = createAppIcon(TextAlignRight, 'bold');
export const Bold = createAppIcon(TextB, 'bold');
export const Highlighter = createAppIcon(HighlighterCircle, 'bold');
export const IndentIncrease = createAppIcon(TextIndent, 'bold');
export const Italic = createAppIcon(TextItalic, 'bold');
export const Table2 = createAppIcon(Table, 'bold');
export const Type = createAppIcon(TextT, 'bold');
