export type NewsSource = 'council' | 'school';

export interface NewsItem {
  id: string;
  source: NewsSource;
  title: string;
  summary: string;
  dateIso: string;
  url: string;
}

export const SOCIAL_LINKS = {
  council: {
    facebook: 'https://www.facebook.com',
    instagram: 'https://www.instagram.com',
    tiktok: 'https://www.tiktok.com',
  },
  school: {
    facebook: 'https://www.facebook.com',
  },
};

const now = Date.now();
const d = (daysAgo: number) => new Date(now - daysAgo * 86400000).toISOString();

export const SCHOOL_NEWS_ITEMS: NewsItem[] = [
  {
    id: 'nw_c_1',
    source: 'council',
    title: 'สภานักเรียนฯ เปิดรับอาสาสมัครงานกีฬาสีประจำปี',
    summary: 'นักเรียนที่สนใจร่วมฝ่ายสถานที่ ประชาสัมพันธ์ และพยาบาลสามารถสมัครได้ถึงวันศุกร์นี้',
    dateIso: d(1),
    url: 'https://www.facebook.com',
  },
  {
    id: 'nw_c_2',
    source: 'council',
    title: 'สรุปผลโหวตกิจกรรมวันปีใหม่และดนตรีในสวน',
    summary: 'ขอบคุณนักเรียนทุกคนที่ร่วมโหวต ติดตามตารางกิจกรรมและจุดลงทะเบียนได้ที่เพจสภานักเรียน',
    dateIso: d(4),
    url: 'https://www.facebook.com',
  },
  {
    id: 'nw_c_3',
    source: 'council',
    title: 'โครงการกล่องรับฟังเสียงนักเรียน ประจำภาคเรียนที่ 2',
    summary: 'ร่วมส่งข้อเสนอแนะเพื่อพัฒนาโรงเรียนผ่านทางช่องทางออนไลน์ของสภานักเรียนเบญจมฯ',
    dateIso: d(8),
    url: 'https://www.facebook.com',
  },
  {
    id: 'nw_s_1',
    source: 'school',
    title: 'ประกาศโรงเรียนเบญจมราชูทิศ เรื่องตารางสอบปลายภาค',
    summary: 'ขอให้นักเรียนทุกระดับชั้นตรวจสอบวัน เวลา และห้องสอบผ่านระบบ BenchamaID หรือบอร์ดวิชาการ',
    dateIso: d(2),
    url: 'https://www.facebook.com',
  },
  {
    id: 'nw_s_2',
    source: 'school',
    title: 'ขอแสดงความยินดีกับตัวแทนนักเรียนแข่งขันวิชาการระดับชาติ',
    summary: 'นักเรียนโรงเรียนเบญจมราชูทิศคว้ารางวัลเหรียญทองและรางวัลชมเชยหลายสาขา',
    dateIso: d(5),
    url: 'https://www.facebook.com',
  },
  {
    id: 'nw_s_3',
    source: 'school',
    title: 'กำหนดการวันหยุดพิเศษและกิจกรรมพัฒนาผู้เรียน',
    summary: 'ติดตามประกาศวันหยุดเพิ่มเติมและกิจกรรมหน้าเสาธงได้ที่เมนูปฏิทินในแอป',
    dateIso: d(11),
    url: 'https://www.facebook.com',
  },
];

export function getRecentNews(source?: NewsSource, days = 15): NewsItem[] {
  const cutoff = Date.now() - days * 86400000;
  return SCHOOL_NEWS_ITEMS.filter(
    (item) =>
      (!source || item.source === source) &&
      (Date.parse(item.dateIso) || 0) >= cutoff
  ).sort((a, b) => Date.parse(b.dateIso) - Date.parse(a.dateIso));
}

export function getPreviewCarouselNews(): NewsItem[] {
  return [
    ...getRecentNews('council', 15).slice(0, 3),
    ...getRecentNews('school', 15).slice(0, 3),
  ];
}
