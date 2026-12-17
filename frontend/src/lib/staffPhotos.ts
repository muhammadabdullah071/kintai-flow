const STAFF_PHOTOS: Record<string, string> = {
  'EMP-003': '/images/washi_staff_kenji.png',
  'EMP-004': '/images/washi_staff_mei.png',
  'EMP-005': '/images/washi_staff_haruki.png',
  'EMP-006': '/images/washi_staff_aoi.png',
  'EMP-007': '/images/washi_staff_yuna.png',
  'EMP-008': '/images/washi_staff_sora.png',
  'EMP-009': '/images/washi_staff_mio.png',
  'EMP-010': '/images/washi_staff_ren.png',
  'EMP-013': '/images/washi_staff_pool_1.png',
  'EMP-014': '/images/washi_staff_pool_2.png',
  'EMP-015': '/images/washi_staff_pool_3.png',
  'EMP-016': '/images/washi_staff_pool_4.png',
};

const STAFF_PHOTO_POOL = [
  '/images/washi_staff_pool_1.png',
  '/images/washi_staff_pool_2.png',
  '/images/washi_staff_pool_3.png',
  '/images/washi_staff_pool_4.png',
];

export function staffPhotoFor(employeeNo: string): string {
  if (STAFF_PHOTOS[employeeNo]) return STAFF_PHOTOS[employeeNo];
  let hash = 0;
  for (let i = 0; i < employeeNo.length; i += 1) hash = (hash * 33 + employeeNo.charCodeAt(i)) >>> 0;
  return STAFF_PHOTO_POOL[hash % STAFF_PHOTO_POOL.length];
}

export const STAFF_PHOTO_LIST = STAFF_PHOTO_POOL;
