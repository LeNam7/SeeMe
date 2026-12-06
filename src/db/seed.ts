import { db, ensureDbSchema, schema } from '@/db';
import { ensureSettingDefaultsExist } from '@/lib/settings';
import { count, eq } from 'drizzle-orm';

const GOOGLE_MAPS_SEED_REVIEWS = [
  {
    authorName: 'Phương Thảo Đào',
    sourcePlatform: 'GOOGLE_MAPS',
    sourceLabel: 'Đánh giá trên Google Maps',
    sourceDate: '5 tháng trước',
    rating: 5,
    quote:
      'Chủ home rất nhiệt tình và đáng yêu . Chăn gối thơm mềm . Đi cả ngày về nằm lên giường mê quá là mê . Thực sự rất thích Lô Lô . Đây là lần 2 ghé rồi nhưng có lẽ mỗi năm phải ghé đủ 4 mùa . Hẹn Lô Lô mùa xuân ngắm hoa đào nhé . Lần này lên 1 sân đầy quat đào nhưng hơi xanh nên chưa được nếm . Hihi',
    isPublished: true,
    sortOrder: 5,
  },
  {
    authorName: 'SANSE AVL',
    sourcePlatform: 'GOOGLE_MAPS',
    sourceLabel: 'Đánh giá trên Google Maps',
    sourceDate: '7 tháng trước',
    rating: 5,
    quote:
      'Home xinh xỉu, nhiều cây xanh mát, chiếc cổng huyền thoại. Bạn quản gia người Lô Lô dễ thương. Mình checkin sớm bạn hỗ trợ nhiệt tình.',
    isPublished: true,
    sortOrder: 6,
  },
  {
    authorName: 'QUY NGUYEN',
    sourcePlatform: 'GOOGLE_MAPS',
    sourceLabel: 'Đánh giá trên Google Maps',
    sourceDate: '11 tháng trước',
    rating: 5,
    quote:
      'Mấy con vịt ở HN lên HG gặp đúng ngày vừa lạnh vừa mưa, may có quả home có điều hoà 2 chiều ấm áp, nhà decor góc nào cũng xinh, mọi thứ vừa vặn, nếu đi lại chắc chắn vẫn ở đây',
    isPublished: true,
    sortOrder: 7,
  },
  {
    authorName: 'Kien Nguyen Trung',
    sourcePlatform: 'GOOGLE_MAPS',
    sourceLabel: 'Đánh giá trên Google Maps',
    sourceDate: '11 tháng trước',
    rating: 5,
    quote:
      '1 ngôi nhà trình tường nguyên bản, ngay giữa trung tâm làng, nằm trên trục chính có cây Hồng rất hót, dường như là 1 trong số ít home là nhà trình tường ở Lô Lô Chải',
    isPublished: true,
    sortOrder: 8,
  },
  {
    authorName: 'Thùy Chi',
    sourcePlatform: 'GOOGLE_MAPS',
    sourceLabel: 'Đánh giá trên Google Maps',
    sourceDate: 'một năm trước',
    rating: 5,
    quote:
      'Home xinh, vị trí đẹp, phục vụ lẩu gà đen ăn tối ngon cực kì. Phòng mình còn nhận được quà tặng của home là 2 khăn chít đầu rất đặc trưng của phụ nữ dân tộc vùng cao. Đối diện home là cafe SEEME luôn, rất nhiều góc check in. Home có cây hồng cực kỳ sai quả, hồng thiệt nha ko phải quả giả nhé. Xung quang cũng rất nhiều quán ăn sáng, quán bánh ăn nhẹ, ăn vặt và các quán cafe signature (như Cafe Cực Bắc), rất thuận tiện để di chuyển qua các điểm này.',
    isPublished: true,
    sortOrder: 9,
  },
  {
    authorName: 'lanthuong nguyen',
    sourcePlatform: 'GOOGLE_MAPS',
    sourceLabel: 'Đánh giá trên Google Maps',
    sourceDate: 'một năm trước',
    rating: 5,
    quote:
      'Phòng Mộc Miên mà mình book siêu đẹp, bạn nhân viên rất đáng yêu, hỗ trợ team mình rất nhiệt tình, bọn mình rất bất ngờ vì book được phòng vừa rẻ, vừa đẹp, lại có cả cây hồng nổi tiếng ở làng, home còn chuẩn bị cả món quà chào mừng và free ngâm chân nữa. Ngoài ra home cũng có trà và lẩu gà đen rất ngon. Nếu có dịp quay lại mình nhất định sẽ lưu trú tại seeme lần nữa.',
    isPublished: true,
    sortOrder: 10,
  },
  {
    authorName: 'Đại Joo',
    sourcePlatform: 'GOOGLE_MAPS',
    sourceLabel: 'Đánh giá trên Google Maps',
    sourceDate: 'một năm trước',
    rating: 5,
    quote:
      'Một trải nghiệm đáng nhớ đến từ Lang Lô Lô Chải, chúng tôi có kì nghỉ tại Home Stay Seeme, đúng như cái tên sau chuyến đi này tôi và bạn bè đã si mê Làng cổ tích này. Cảnh vật như trong một câu chuyện cổ tích. Nhân viên phục vụ rất tận tâm, phải nhấn mạnh là tận tâm vì bạn nữ nhân viên người dân tộc địa phương không cho chúng tôi phải bận tâm điều gì, họ sẽ hỗ trợ bạn ngay khi được yêu cầu. Trải nghiệm ngâm chân nước lá vào cuối ngày là một trải nghiệm đáng nhớ sau một hành trình dài lên tới đây, mọi mệt mỏi như tan biến ngay khoảng khắc chúng tôi ngâm chân nước lá. Ngày hôm sau còn được tặng kèm khăn thổ cẩm. Và tất cả hai điều đó đã bao gồm trong giá phòng, thật tuyệt vời. Nhất định sẽ quay lại nơi này. Cám ơn Seeme và Lô Lô Chải ✨',
    isPublished: true,
    sortOrder: 11,
  },
  {
    authorName: 'Tuấn Khuất Đình',
    sourcePlatform: 'GOOGLE_MAPS',
    sourceLabel: 'Đánh giá trên Google Maps',
    sourceDate: 'một năm trước',
    rating: 5,
    quote:
      'Homestay decor cực kỳ đẹp và xinh. Không gian rộng rãi, có 1 phòng to có sức chứa tầm 6-8 người, cực kỳ phù hợp cho các gia đình muốn thuê. Lẩu ở đây cũng siêu ngon. Bạn nhân viên cực kỳ niềm nở và thân thiện, còn phụ tụi mình xếp hành lý nữa.',
    isPublished: true,
    sortOrder: 12,
  },
];

async function ensureGoogleMapsReviewsSeeded(): Promise<void> {
  const markerKey = 'reviews_google_maps_seeded_v1';
  const existingMarker = await db
    .select()
    .from(schema.siteSettings)
    .where(eq(schema.siteSettings.key, markerKey));
  if (existingMarker.length > 0) return;

  const [{ value: gmapsCount }] = await db
    .select({ value: count() })
    .from(schema.reviews)
    .where(eq(schema.reviews.sourcePlatform, 'GOOGLE_MAPS'));

  if (Number(gmapsCount) === 0) {
    await db.insert(schema.reviews).values(GOOGLE_MAPS_SEED_REVIEWS);
  }

  await db
    .insert(schema.siteSettings)
    .values({ key: markerKey, value: { seededAt: new Date().toISOString() } })
    .onConflictDoNothing();
}

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      await ensureDbSchema();
      await ensureSettingDefaultsExist();

      const [{ value: roomCount }] = await db.select({ value: count() }).from(schema.rooms);
      if (Number(roomCount) > 0) {
        await ensureGoogleMapsReviewsSeeded();
        return;
      }

      const roomsData = [
        {
          slug: 'hoa-le',
          name: 'Phòng Hoa Lê',
          subtitle: 'Phòng đôi 2 khách (tối đa 3 khách) · Giường Queen 2m x 2,2m',
          description:
            'Không gian ấm cúng dành cho cặp đôi hoặc khách đi lẻ, bài trí gỗ tự nhiên kết hợp tường trình đất giữ ấm mùa đông và thoáng mát mùa hè tại thôn Lô Lô Chải.',
          standardCapacity: 2,
          maxCapacity: 3,
          bedConfig: 'Một giường đôi Queen Size (2m x 2,2m)',
          sizeSqm: 22,
          bathroomType: 'WC khép kín',
          viewType: 'Hướng bản Lô Lô Chải & vườn nhà',
          amenities: [
            'Điều hòa 2 chiều',
            'Đèn ngủ',
            'Máy sấy tóc',
            'Thiết bị vệ sinh cao cấp',
            'Đèn sưởi nhà tắm thông minh',
            'Đệm lò xo 25cm',
            'Chăn bông',
            'Khăn tắm',
            'Dép đi trong nhà',
            'Giá để đồ',
            'Móc treo quần áo',
            'Bàn trà',
          ],
          highlights: [
            'WC khép kín riêng tư',
            'Điều hòa 2 chiều & đèn sưởi nhà tắm',
            'Bàn trà riêng đón sáng sớm cao nguyên',
          ],
          baseWeekdayPrice: 1_000_000,
          baseWeekendPrice: 1_000_000,
          totalUnits: 1,
          isPriceConfigured: true,
          isActive: true,
          sortOrder: 1,
          images: [
            {
              url: '/assets/img/seeme/hoa-le-bed-1.jpg',
              altText: 'Phòng Hoa Lê — Giường đôi Queen Size 2m x 2,2m, tường trình đất và bàn trà đèn ngủ ấm áp',
              sourceType: 'official',
              creditText: 'SEEME Homestay Official Fanpage (Album Phòng Hoa Lê)',
              isPrimary: true,
            },
            {
              url: '/assets/img/seeme/hoa-le-bed-2.jpg',
              altText: 'Phòng Hoa Lê — Toàn cảnh phòng nghỉ với trần gỗ, giá treo đồ và tường đất nện',
              sourceType: 'official',
              creditText: 'SEEME Homestay Official Fanpage (Album Phòng Hoa Lê)',
              isPrimary: false,
            },
            {
              url: '/assets/img/seeme/hoa-le-3.jpg',
              altText: 'Phòng Hoa Lê — Cánh cửa gỗ tự nhiên và biển gỗ khắc tên Phòng Hoa Lê',
              sourceType: 'official',
              creditText: 'SEEME Homestay Official Fanpage (Album Phòng Hoa Lê)',
              isPrimary: false,
            },
            {
              url: '/assets/img/seeme/hoa-le-1.jpg',
              altText: 'Phòng Hoa Lê — Giá gỗ treo khăn thổ cẩm Lô Lô và cành hoa lê trang trí',
              sourceType: 'official',
              creditText: 'SEEME Homestay Official Fanpage (Album Phòng Hoa Lê)',
              isPrimary: false,
            },
            {
              url: '/assets/img/seeme/hoa-le-2.jpg',
              altText: 'Phòng Hoa Lê — WC khép kín với vòi sen đồng cổ điển và bồn rửa gốm vẽ tay',
              sourceType: 'official',
              creditText: 'SEEME Homestay Official Fanpage (Album Phòng Hoa Lê)',
              isPrimary: false,
            },
            {
              url: '/assets/img/seeme/hoa-le-5.jpg',
              altText: 'Phòng Hoa Lê — Đĩa gỗ vẽ tay cành hoa lê trắng trên nền tường đất trình',
              sourceType: 'official',
              creditText: 'SEEME Homestay Official Fanpage (Album Phòng Hoa Lê)',
              isPrimary: false,
            },
          ],
        },
        {
          slug: 'anh-dao',
          name: 'Phòng Anh Đào',
          subtitle: 'Phòng 3 khách (tối đa 4 khách) · 1 giường Queen & 1 giường đơn',
          description:
            'Phòng được thiết kế cho nhóm bạn ba người hoặc gia đình nhỏ với một giường đôi và một giường đơn tách biệt, trang bị đầy đủ tiện nghi giữ ấm cao nguyên đá.',
          standardCapacity: 3,
          maxCapacity: 4,
          bedConfig: 'Một giường đôi Queen Size (1,8m x 2m) + Một giường đơn (1,2m x 2m)',
          sizeSqm: 26,
          bathroomType: 'WC khép kín',
          viewType: 'Hướng mái ngói âm dương Lô Lô Chải',
          amenities: [
            'Điều hòa 2 chiều',
            'Đèn ngủ',
            'Máy sấy tóc',
            'Thiết bị vệ sinh cao cấp',
            'Đèn sưởi nhà tắm thông minh',
            'Đệm lò xo 25cm',
            'Chăn bông',
            'Khăn tắm',
            'Dép đi trong nhà',
            'Giá để đồ',
            'Móc treo quần áo',
            'Bàn trà',
          ],
          highlights: [
            'Bố cục 1 giường đôi + 1 giường đơn linh hoạt cho 3 người',
            'Đệm lò xo 25cm & chăn bông dày dặn',
            'WC khép kín có đèn sưởi thông minh',
          ],
          baseWeekdayPrice: 1_400_000,
          baseWeekendPrice: 1_400_000,
          totalUnits: 1,
          isPriceConfigured: true,
          isActive: true,
          sortOrder: 2,
          images: [
            {
              url: '/assets/img/seeme/anh-dao-1.jpg',
              altText: 'Phòng Anh Đào — Giường đôi và giường đơn ấm cúng với gối hoa văn sắc đỏ nổi bật',
              sourceType: 'official',
              creditText: 'SEEME Homestay Official Fanpage (Album Phòng Anh Đào)',
              isPrimary: true,
            },
            {
              url: '/assets/img/seeme/anh-dao-2.jpg',
              altText: 'Phòng Anh Đào — Bức tranh thổ cẩm thêu tay trang trí trên tường gỗ mộc',
              sourceType: 'official',
              creditText: 'SEEME Homestay Official Fanpage (Album Phòng Anh Đào)',
              isPrimary: false,
            },
            {
              url: '/assets/img/seeme/anh-dao-3.jpg',
              altText: 'Phòng Anh Đào — Cửa gỗ và biển gỗ khắc tên Phòng Anh Đào',
              sourceType: 'official',
              creditText: 'SEEME Homestay Official Fanpage (Album Phòng Anh Đào)',
              isPrimary: false,
            },
            {
              url: '/assets/img/seeme/anh-dao-4.jpg',
              altText: 'Phòng Anh Đào — Giá treo quần áo gỗ tự nhiên và góc phòng gọn gàng',
              sourceType: 'official',
              creditText: 'SEEME Homestay Official Fanpage (Album Phòng Anh Đào)',
              isPrimary: false,
            },
            {
              url: '/assets/img/seeme/anh-dao-5.jpg',
              altText: 'Phòng Anh Đào — Phòng tắm khép kín lát gạch thẻ xanh với vòi sen đồng cổ điển',
              sourceType: 'official',
              creditText: 'SEEME Homestay Official Fanpage (Album Phòng Anh Đào)',
              isPrimary: false,
            },
          ],
        },
        {
          slug: 'lo-lo-hoa',
          name: 'Phòng Lô Lô Hoa',
          subtitle: 'Phòng gia đình 4 khách (tối đa 5 khách) · 02 giường đôi Queen Size',
          description:
            'Phòng rộng rãi cho gia đình hoặc nhóm bạn bốn người với hai giường đôi Queen Size 1,8m x 2m, ánh sáng dịu và khoảng bàn trà để cả nhóm quây quần buổi tối.',
          standardCapacity: 4,
          maxCapacity: 5,
          bedConfig: '02 giường đôi Queen Size (1,8m x 2m)',
          sizeSqm: 32,
          bathroomType: 'WC khép kín',
          viewType: 'Hướng sân nhà & triền núi Lũng Cú',
          amenities: [
            'Điều hòa 2 chiều',
            'Đèn ngủ',
            'Máy sấy tóc',
            'Thiết bị vệ sinh cao cấp',
            'Đèn sưởi nhà tắm thông minh',
            'Đệm lò xo 25cm',
            'Chăn bông',
            'Khăn tắm',
            'Dép đi trong nhà',
            'Giá để đồ',
            'Móc treo quần áo',
            'Bàn trà',
          ],
          highlights: [
            '02 giường đôi Queen Size thoải mái cho 4 người',
            'Không gian gỗ ấm áp, bàn trà riêng trong phòng',
            'Đầy đủ sưởi ấm điều hòa 2 chiều & đèn sưởi phòng tắm',
          ],
          baseWeekdayPrice: 1_600_000,
          baseWeekendPrice: 1_600_000,
          totalUnits: 1,
          isPriceConfigured: true,
          isActive: true,
          sortOrder: 3,
          images: [
            {
              url: '/assets/img/seeme/lo-lo-hoa-1.jpg',
              altText: 'Phòng Lô Lô Hoa — 02 giường đôi Queen Size ấm áp với gối họa tiết hoa và đèn ngủ gốm',
              sourceType: 'official',
              creditText: 'SEEME Homestay Official Fanpage (Album Phòng Lô Lô Hoa)',
              isPrimary: true,
            },
            {
              url: '/assets/img/seeme/lo-lo-hoa-2.jpg',
              altText: 'Phòng Lô Lô Hoa — Phòng tắm khép kín vòi sen đồng và bồn rửa gốm nghệ thuật',
              sourceType: 'official',
              creditText: 'SEEME Homestay Official Fanpage (Album Phòng Lô Lô Hoa)',
              isPrimary: false,
            },
            {
              url: '/assets/img/seeme/lo-lo-hoa-3.jpg',
              altText: 'Phòng Lô Lô Hoa — Khay trà gỗ và bộ chén hoa thưởng trà trong phòng',
              sourceType: 'official',
              creditText: 'SEEME Homestay Official Fanpage (Album Phòng Lô Lô Hoa)',
              isPrimary: false,
            },
            {
              url: '/assets/img/seeme/lo-lo-hoa-4.jpg',
              altText: 'Phòng Lô Lô Hoa — Tường trình đất trang trí vải thổ cẩm truyền thống người Lô Lô',
              sourceType: 'official',
              creditText: 'SEEME Homestay Official Fanpage (Album Phòng Lô Lô Hoa)',
              isPrimary: false,
            },
            {
              url: '/assets/img/seeme/lo-lo-hoa-5.jpg',
              altText: 'Phòng Lô Lô Hoa — Giá gỗ để đồ kèm dép đi trong nhà gọn gàng',
              sourceType: 'official',
              creditText: 'SEEME Homestay Official Fanpage (Album Phòng Lô Lô Hoa)',
              isPrimary: false,
            },
          ],
        },
        {
          slug: 'moc-mien',
          name: 'Phòng Mộc Miên',
          subtitle: 'Phòng lớn 6 khách (tối đa 8 khách) · 3 giường đôi Queen & Ban công riêng',
          description:
            'Hạng phòng lớn nhất tại SEEME với ba giường đôi Queen Size, có ban công riêng, 02 máy sưởi dầu công suất ổn định và phòng tắm khép kín bồn rửa đôi tiện nghi cho đoàn 6 người.',
          standardCapacity: 6,
          maxCapacity: 8,
          bedConfig: '3 giường đôi Queen Size (1,8m x 2m)',
          sizeSqm: 44,
          bathroomType: 'WC khép kín bồn rửa đôi',
          viewType: 'Ban công hướng thôn Lô Lô Chải & núi đá',
          amenities: [
            '02 Máy sưởi dầu',
            'Ban công',
            'Đèn ngủ',
            'Máy sấy tóc',
            'Thiết bị vệ sinh cao cấp',
            'Đèn sưởi nhà tắm thông minh',
            'Đệm lò xo 25cm',
            'Chăn bông',
            'Khăn tắm',
            'Dép đi trong nhà',
            'Giá để đồ',
            'Móc treo quần áo',
            'Bàn trà',
          ],
          highlights: [
            'Ban công riêng thoáng nhìn ra bản và mây núi Lũng Cú',
            '02 máy sưởi dầu giữ hơi ấm êm dịu suốt đêm vùng cao',
            'WC khép kín rộng với bồn rửa đôi cho nhóm 6 khách',
          ],
          baseWeekdayPrice: 2_700_000,
          baseWeekendPrice: 2_700_000,
          totalUnits: 1,
          isPriceConfigured: true,
          isActive: true,
          sortOrder: 4,
          images: [
            {
              url: '/assets/img/seeme/moc-mien-1.jpg',
              altText: 'Phòng Mộc Miên — Không gian rộng rãi cho 6 khách với 3 giường đôi Queen, trần gỗ và bàn trà bệt',
              sourceType: 'official',
              creditText: 'SEEME Homestay Official Fanpage (Album Phòng Mộc Miên)',
              isPrimary: true,
            },
            {
              url: '/assets/img/seeme/moc-mien-3.jpg',
              altText: 'Phòng Mộc Miên — Hệ xà gỗ truyền thống, ánh đèn vàng ấm và ban công thoáng đãng',
              sourceType: 'official',
              creditText: 'SEEME Homestay Official Fanpage (Album Phòng Mộc Miên)',
              isPrimary: false,
            },
            {
              url: '/assets/img/seeme/moc-mien-4.jpg',
              altText: 'Phòng Mộc Miên — Tường trình đất nguyên bản bên các giường ngủ rộng rãi',
              sourceType: 'official',
              creditText: 'SEEME Homestay Official Fanpage (Album Phòng Mộc Miên)',
              isPrimary: false,
            },
            {
              url: '/assets/img/seeme/moc-mien-2.jpg',
              altText: 'Phòng Mộc Miên — WC khép kín với bồn rửa đôi gốm vẽ tay và vòi đồng tiện nghi cho đoàn 6 khách',
              sourceType: 'official',
              creditText: 'SEEME Homestay Official Fanpage (Album Phòng Mộc Miên)',
              isPrimary: false,
            },
            {
              url: '/assets/img/seeme/moc-mien-5.jpg',
              altText: 'Phòng Mộc Miên — Đèn ngủ gốm bản địa và gối thổ cẩm đầu giường',
              sourceType: 'official',
              creditText: 'SEEME Homestay Official Fanpage (Album Phòng Mộc Miên)',
              isPrimary: false,
            },
          ],
        },
      ];

      for (const r of roomsData) {
        const { images, ...roomFields } = r;
        const [insertedRoom] = await db.insert(schema.rooms).values(roomFields).returning();
        for (let idx = 0; idx < images.length; idx++) {
          await db.insert(schema.roomImages).values({
            roomId: insertedRoom.id,
            url: images[idx].url,
            altText: images[idx].altText,
            sourceType: images[idx].sourceType,
            creditText: images[idx].creditText,
            isPrimary: images[idx].isPrimary,
            sortOrder: idx,
          });
        }
      }

      // Seed Official SEEME Evening Menu (Lẩu / BBQ / Món phụ & Đồ uống)
      await db.insert(schema.extraServices).values([
        // LẨU (Nồi tối thiểu 2 người)
        {
          slug: 'lau-bo-cao-ma',
          name: 'Lẩu bò Cao Mã',
          category: 'FOOD',
          description:
            'Nồi lẩu thịt bò vùng cao ngọt nước dùng, kèm rau xanh Lũng Cú, nấm, đậu phụ và ngô ngọt (nồi tối thiểu 2 người).',
          price: 220_000,
          unit: 'người',
          imageUrl: '/assets/img/seeme/food-lau-ban-tra.jpg',
          imageAlt: 'Nồi lẩu nóng hổi tại SEEME Homestay',
          sourceType: 'official',
          isAvailable: true,
          isPriceConfigured: true,
          sortOrder: 1,
        },
        {
          slug: 'lau-ga-den-ban',
          name: 'Lẩu gà đen bản',
          category: 'FOOD',
          description:
            'Đặc sản gà đen bản địa thịt chắc thơm, ninh nước dùng ngọt thanh kèm đầy đủ rau nấm và củ quả (nồi tối thiểu 2 người).',
          price: 220_000,
          unit: 'người',
          imageUrl: '/assets/img/seeme/food-lau-ga-den.jpg',
          imageAlt: 'Nồi lẩu gà đen bản bên tường trình đất tại SEEME Homestay',
          sourceType: 'official',
          isAvailable: true,
          isPriceConfigured: true,
          sortOrder: 2,
        },
        {
          slug: 'lau-ga-doi',
          name: 'Lẩu gà đồi',
          category: 'FOOD',
          description:
            'Gà đồi thả vườn thịt dai ngọt, phục vụ nóng hổi ngay tại sân homestay kèm rau nấm cao nguyên (nồi tối thiểu 2 người).',
          price: 170_000,
          unit: 'người',
          imageUrl: '/assets/img/seeme/food-lau-ga-den.jpg',
          imageAlt: 'Nồi lẩu gà đồi nóng tại SEEME Homestay',
          sourceType: 'official',
          isAvailable: true,
          isPriceConfigured: true,
          sortOrder: 3,
        },
        // BBQ
        {
          slug: 'bbq-ba-chi-bo-uc',
          name: 'Ba chỉ bò Úc nướng BBQ',
          category: 'FOOD',
          description: 'Thịt ba chỉ bò Úc cắt lát vừa nướng than hồng, mềm ngọt và thơm béo.',
          price: 250_000,
          unit: '500g',
          imageUrl: '/assets/img/seeme/food-bbq-beer.jpg',
          imageAlt: 'Bếp nướng BBQ than hồng tại SEEME Homestay',
          sourceType: 'official',
          isAvailable: true,
          isPriceConfigured: true,
          sortOrder: 4,
        },
        {
          slug: 'bbq-suon-tang',
          name: 'Sườn tảng nướng BBQ',
          category: 'FOOD',
          description: 'Sườn tảng ướp gia vị đậm đà, nướng xém cạnh trên bếp than hoa ngoài sân.',
          price: 225_000,
          unit: '500g',
          imageUrl: '/assets/img/seeme/food-bbq-beer.jpg',
          imageAlt: 'Sườn tảng nướng BBQ tại SEEME Homestay',
          sourceType: 'official',
          isAvailable: true,
          isPriceConfigured: true,
          sortOrder: 5,
        },
        {
          slug: 'bbq-ba-chi-lon-den',
          name: 'Ba chỉ lợn đen nướng BBQ',
          category: 'FOOD',
          description: 'Thịt lợn đen bản địa Hà Giang săn chắc, nướng giòn bì thơm lừng.',
          price: 200_000,
          unit: '500g',
          imageUrl: '/assets/img/seeme/food-bbq-beer.jpg',
          imageAlt: 'Ba chỉ lợn đen nướng BBQ tại SEEME',
          sourceType: 'official',
          isAvailable: true,
          isPriceConfigured: true,
          sortOrder: 6,
        },
        {
          slug: 'bbq-suon-cotlet',
          name: 'Sườn cotlet nướng BBQ',
          category: 'FOOD',
          description: 'Sườn cotlet tẩm ướp sẵn, nướng bếp than mềm thơm dễ ăn cho cả gia đình.',
          price: 200_000,
          unit: '500g',
          imageUrl: '/assets/img/seeme/food-bbq-beer.jpg',
          imageAlt: 'Sườn cotlet nướng BBQ tại SEEME',
          sourceType: 'official',
          isAvailable: true,
          isPriceConfigured: true,
          sortOrder: 7,
        },
        {
          slug: 'bbq-ba-chi-lon',
          name: 'Ba chỉ lợn nướng BBQ',
          category: 'FOOD',
          description: 'Ba chỉ lợn tươi tẩm ướp gia vị nướng than hồng đậm vị.',
          price: 175_000,
          unit: '500g',
          imageUrl: '/assets/img/seeme/food-bbq-beer.jpg',
          imageAlt: 'Ba chỉ lợn nướng BBQ tại SEEME',
          sourceType: 'official',
          isAvailable: true,
          isPriceConfigured: true,
          sortOrder: 8,
        },
        {
          slug: 'bbq-u-bo-ha-giang',
          name: 'U bò Hà Giang nướng BBQ',
          category: 'FOOD',
          description: 'Đặc sản u bò vùng cao giòn sần sật, nướng than cực hợp lai rai buổi tối.',
          price: 175_000,
          unit: '500g',
          imageUrl: '/assets/img/seeme/food-bbq-beer.jpg',
          imageAlt: 'U bò Hà Giang nướng BBQ tại SEEME',
          sourceType: 'official',
          isAvailable: true,
          isPriceConfigured: true,
          sortOrder: 9,
        },
        {
          slug: 'bbq-xuc-xich-pho-mai',
          name: 'Xúc xích phô mai nướng',
          category: 'FOOD',
          description: 'Xúc xích nhân phô mai béo ngậy, nướng xém thơm cho tiệc BBQ.',
          price: 15_000,
          unit: 'cái',
          imageUrl: '/assets/img/seeme/food-bbq-beer.jpg',
          imageAlt: 'Xúc xích phô mai nướng BBQ',
          sourceType: 'official',
          isAvailable: true,
          isPriceConfigured: true,
          sortOrder: 10,
        },
        // MÓN PHỤ & ĐỒ UỐNG
        {
          slug: 'mon-bap-bo-hoa',
          name: 'Bắp bò hoa thái sẵn',
          category: 'ADDON',
          description: 'Đĩa bắp bò hoa tươi thái mỏng gọi thêm nhúng lẩu hoặc nướng.',
          price: 250_000,
          unit: '500g',
          imageUrl: '/assets/img/seeme/food-lau-ban-tra.jpg',
          imageAlt: 'Bắp bò hoa thái sẵn ăn lẩu',
          sourceType: 'official',
          isAvailable: true,
          isPriceConfigured: true,
          sortOrder: 11,
        },
        {
          slug: 'mon-ga-den-ban',
          name: 'Gà đen bản (gọi thêm)',
          category: 'ADDON',
          description: 'Thịt gà đen bản địa chặt sẵn gọi thêm cho nồi lẩu hoặc nướng.',
          price: 250_000,
          unit: 'nửa con',
          imageUrl: '/assets/img/seeme/food-lau-ga-den.jpg',
          imageAlt: 'Gà đen bản địa Hà Giang',
          sourceType: 'official',
          isAvailable: true,
          isPriceConfigured: true,
          sortOrder: 12,
        },
        {
          slug: 'mon-ga-doi',
          name: 'Gà đồi (gọi thêm)',
          category: 'ADDON',
          description: 'Thịt gà đồi chặt sẵn gọi thêm cho bữa lẩu hoặc tiệc nướng.',
          price: 200_000,
          unit: 'nửa con',
          imageUrl: '/assets/img/seeme/food-lau-ga-den.jpg',
          imageAlt: 'Gà đồi gọi thêm tại SEEME',
          sourceType: 'official',
          isAvailable: true,
          isPriceConfigured: true,
          sortOrder: 13,
        },
        {
          slug: 'mon-ruou-tam-giac-mach',
          name: 'Rượu tam giác mạch',
          category: 'ADDON',
          description: 'Đặc sản rượu ủ từ hạt tam giác mạch cao nguyên đá Đồng Văn, thơm dịu ấm nồng.',
          price: 120_000,
          unit: 'lít',
          imageUrl: '/assets/img/seeme/food-shan-tuyet-bar.jpg',
          imageAlt: 'Đặc sản đồ uống vùng cao tại SEEME Homestay',
          sourceType: 'official',
          isAvailable: true,
          isPriceConfigured: true,
          sortOrder: 14,
        },
        {
          slug: 'mon-ruou-ngo',
          name: 'Rượu Ngô men lá',
          category: 'ADDON',
          description: 'Rượu ngô bản địa truyền thống nấu men lá vùng cao Hà Giang.',
          price: 80_000,
          unit: 'lít',
          imageUrl: '/assets/img/seeme/food-shan-tuyet-bar.jpg',
          imageAlt: 'Rượu ngô bản địa Hà Giang tại SEEME',
          sourceType: 'official',
          isAvailable: true,
          isPriceConfigured: true,
          sortOrder: 15,
        },
        {
          slug: 'mon-bia-tam-giac-mach',
          name: 'Bia Tam giác mạch (Highland Moon)',
          category: 'ADDON',
          description: 'Bia thủ công ủ từ hạt tam giác mạch Đồng Văn, mát dịu cực hợp tiệc nướng BBQ.',
          price: 80_000,
          unit: 'chai',
          imageUrl: '/assets/img/seeme/food-bbq-beer.jpg',
          imageAlt: 'Bia Tam giác mạch Đồng Văn tại SEEME Homestay',
          sourceType: 'official',
          isAvailable: true,
          isPriceConfigured: true,
          sortOrder: 16,
        },
        {
          slug: 'mon-xien-rau-cu',
          name: 'Xiên rau củ nướng',
          category: 'ADDON',
          description: 'Rau củ tươi vùng cao xiên sẵn ăn kèm chống ngấy cho bữa nướng BBQ.',
          price: 30_000,
          unit: '3 xiên',
          imageUrl: '/assets/img/seeme/food-bbq-beer.jpg',
          imageAlt: 'Xiên rau củ nướng BBQ',
          sourceType: 'official',
          isAvailable: true,
          isPriceConfigured: true,
          sortOrder: 17,
        },
        {
          slug: 'mon-mi-goi',
          name: 'Mì gói ăn kèm lẩu',
          category: 'ADDON',
          description: 'Mì gói gọi thêm nhúng lẩu nóng buổi tối.',
          price: 7_000,
          unit: 'gói',
          imageUrl: '/assets/img/seeme/food-lau-ban-tra.jpg',
          imageAlt: 'Mì gói ăn kèm lẩu SEEME',
          sourceType: 'official',
          isAvailable: true,
          isPriceConfigured: true,
          sortOrder: 18,
        },
      ]);

      // Seed Verified Guest Reviews (verbatim from Fanpage + Google Maps evidence)
      await db.insert(schema.reviews).values([
        {
          authorName: 'Thảo Nguyễn',
          sourcePlatform: 'FACEBOOK',
          sourceLabel: 'Đánh giá công khai trên Facebook Fanpage',
          sourceDate: '9 tháng 5',
          rating: 5,
          quote:
            'Home sạch sẽ, phòng ấm áp, có cả mùng ngủ. Nhân viên rất nhiệt tình và chu đáo. Mình lựa chọn ăn tối tại home luôn. Đồ ăn ngon vừa khẩu vị. Nếu có quay lại lô lô nhất định sẽ lựa chọn seemee đầu tiên ❤️ Vì đã si mê 🥰',
          isPublished: true,
          sortOrder: 1,
        },
        {
          authorName: 'Huyền Thanh Trần',
          sourcePlatform: 'FACEBOOK',
          sourceLabel: 'Đánh giá công khai trên Facebook Fanpage',
          sourceDate: '29 tháng 10, 2025',
          rating: 5,
          quote:
            'Đến 1 lần luỵ mãi, thích cái cách bài trí của home, thích cửa lối vào. Hy vọng có duyên gặp lại vào 1 ngày gần nhất.',
          isPublished: true,
          sortOrder: 2,
        },
        {
          authorName: 'Minh Giang',
          sourcePlatform: 'FACEBOOK',
          sourceLabel: 'Đánh giá công khai trên Facebook Fanpage',
          sourceDate: '10 tháng 3, 2024',
          rating: 5,
          quote:
            'Buổi tối bên bếp lửa nướng khoai ngô, ăn lẩu bò, gà nướng thật sự là trải nghiệm k thể quên khi lần đầu đi Lô lô chải lại may mắn đc ở tại Seeme homestay',
          isPublished: true,
          sortOrder: 3,
        },
        {
          authorName: 'Nguyễn Liêm',
          sourcePlatform: 'FACEBOOK',
          sourceLabel: 'Đánh giá công khai trên Facebook Fanpage',
          sourceDate: '9 tháng 5',
          rating: 5,
          quote: 'Khi có dịp nhất định sẽ quay lại Homestay SEEME này!',
          isPublished: true,
          sortOrder: 4,
        },
      ]);
      await ensureGoogleMapsReviewsSeeded();

      // Seed Official Holiday Pricing Rule (+200,000 VND / room / night)
      await db.insert(schema.pricingRules).values([
        {
          name: 'Phụ thu Lễ / Tết (+200.000 đ / phòng / đêm)',
          ruleType: 'HOLIDAY',
          roomId: null,
          startDate: '2027-01-01',
          endDate: '2027-01-03',
          daysOfWeek: null,
          priceMode: 'AMOUNT_DELTA',
          amount: 200_000,
          priority: 100,
          note: 'Lễ Tết mỗi phòng phụ thu 200.000 đ/đêm; không hoàn tiền và không đổi ngày.',
          isActive: true,
        },
      ]);
    })();
  }
  await seedPromise;
}

if (require.main === module) {
  ensureSeeded()
    .then(() => {
      console.log('SEEME database schema & seed ensured successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
