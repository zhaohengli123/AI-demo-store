"""Generate the deterministic SQLite demo database.

The macro data points sourced from the World Bank are retained as a local snapshot.
All internal operating data, customer data, feedback, and most market-size estimates
are synthetic and explicitly labelled as simulated in the database and UI.
"""

from __future__ import annotations

import calendar
import hashlib
import json
import random
import shutil
import sqlite3
from datetime import date
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
DB_PATH = ROOT / "backend" / "data" / "sf_global_insight.db"
SEED = 20261206
DATA_VERSION = "demo_v2.0_2026-12-07"
AS_OF = "2026-11-30"


COUNTRIES = {
    "SGP": {
        "name_zh": "新加坡",
        "name_en": "Singapore",
        "region": "Southeast Asia",
        "gdp_usd": 572_877_260_178.427,
        "trade_pct_gdp": 168.333440168257,
        "ecommerce_gmv_bn": 12.4,
        "ecommerce_growth": 12.8,
        "logistics_market_bn": 6.2,
        "logistics_growth": 8.2,
        "cross_border_bn": 3.8,
        "readiness": 91.0,
        "competition_intensity": 82.0,
        "sf_revenue_m_usd": 18.6,
        "sf_orders_k": 32.0,
        "customers": 90,
        "satisfaction": 4.42,
        "completeness": 82.0,
    },
    "MYS": {
        "name_zh": "马来西亚",
        "name_en": "Malaysia",
        "region": "Southeast Asia",
        "gdp_usd": 422_227_005_428.688,
        "trade_pct_gdp": 149.440228097056,
        "ecommerce_gmv_bn": 28.0,
        "ecommerce_growth": 16.4,
        "logistics_market_bn": 9.6,
        "logistics_growth": 12.1,
        "cross_border_bn": 6.1,
        "readiness": 76.0,
        "competition_intensity": 64.0,
        "sf_revenue_m_usd": 24.3,
        "sf_orders_k": 48.0,
        "customers": 120,
        "satisfaction": 4.25,
        "completeness": 92.0,
    },
    "VNM": {
        "name_zh": "越南",
        "name_en": "Vietnam",
        "region": "Southeast Asia",
        "gdp_usd": 476_324_572_783.807,
        "trade_pct_gdp": 164.874760798126,
        "ecommerce_gmv_bn": 25.0,
        "ecommerce_growth": 20.1,
        "logistics_market_bn": 8.9,
        "logistics_growth": 15.4,
        "cross_border_bn": 5.3,
        "readiness": 69.0,
        "competition_intensity": 58.0,
        "sf_revenue_m_usd": 15.8,
        "sf_orders_k": 36.0,
        "customers": 90,
        "satisfaction": 4.18,
        "completeness": 78.0,
    },
}

CUSTOMER_TYPES = {
    "local_seller": {
        "zh": "马来西亚本地卖家",
        "en": "Malaysia local seller",
        "base_revenue": (3_800, 42_000),
        "base_orders": (35, 420),
        "aov": (120, 1_450),
        "repurchase": (0.56, 0.84),
        "delay_rate": (0.04, 0.12),
        "complaint_rate": (0.012, 0.052),
        "satisfaction": (4.05, 4.62),
        "growth": (0.06, 0.24),
        "price_sensitivity": (3.5, 4.8),
        "speed_priority": (3.8, 4.9),
        "customs_priority": (3.9, 5.0),
    },
    "china_seller": {
        "zh": "中国出海马来西亚卖家",
        "en": "China cross-border seller",
        "base_revenue": (5_000, 58_000),
        "base_orders": (120, 1_200),
        "aov": (35, 280),
        "repurchase": (0.64, 0.91),
        "delay_rate": (0.05, 0.15),
        "complaint_rate": (0.018, 0.061),
        "satisfaction": (3.95, 4.51),
        "growth": (0.10, 0.31),
        "price_sensitivity": (3.0, 4.7),
        "speed_priority": (4.0, 5.0),
        "customs_priority": (3.6, 4.8),
    },
    "individual": {
        "zh": "马来西亚个人客户",
        "en": "Malaysia individual",
        "base_revenue": (55, 680),
        "base_orders": (2, 26),
        "aov": (22, 98),
        "repurchase": (0.12, 0.48),
        "delay_rate": (0.06, 0.18),
        "complaint_rate": (0.022, 0.085),
        "satisfaction": (3.72, 4.38),
        "growth": (-0.04, 0.14),
        "price_sensitivity": (4.0, 5.0),
        "speed_priority": (2.8, 4.2),
        "customs_priority": (2.0, 3.6),
    },
}

INDUSTRIES = ["ecommerce", "brand_export", "distribution", "electronics", "fashion", "personal"]
PRODUCTS = ["cross_border_express", "ecommerce_line", "bonded_fulfillment", "heavy_freight"]
LANES = {
    "SGP": "中国华南 → 新加坡",
    "MYS": "中国华南 → 吉隆坡/巴生谷",
    "VNM": "中国华南 → 胡志明/河内",
}


SOURCES = [
    {
        "id": "SRC-WB-GDP",
        "name": "World Bank GDP (current US$)",
        "data_type": "real_public",
        "institution": "World Bank",
        "url": "https://data.worldbank.org/indicator/NY.GDP.MKTP.CD",
        "published_at": "2026-11-11",
        "accessed_at": "2026-12-06",
        "status": "valid",
    },
    {
        "id": "SRC-WB-TRADE",
        "name": "World Bank Trade (% of GDP)",
        "data_type": "real_public",
        "institution": "World Bank",
        "url": "https://data.worldbank.org/indicator/TG.VAL.TOTL.GD.ZS",
        "published_at": "2026-11-11",
        "accessed_at": "2026-12-06",
        "status": "valid",
    },
    {
        "id": "SRC-ECONOMY-SEA",
        "name": "e-Conomy SEA report reference",
        "data_type": "simulated",
        "institution": "Google, Temasek and Bain",
        "url": "https://e-conomysea.com/",
        "published_at": "2025-11-01",
        "accessed_at": "2026-12-06",
        "status": "partial",
    },
    {
        "id": "SRC-DEMO-OPS",
        "name": "SF Global Insight simulated operating data",
        "data_type": "simulated",
        "institution": "内部演示数据集",
        "url": None,
        "published_at": "2026-11-30",
        "accessed_at": "2026-12-06",
        "status": "valid",
    },
    {
        "id": "SRC-DEMO-VOC",
        "name": "SF Global Insight multilingual feedback demo set",
        "data_type": "simulated",
        "institution": "内部演示数据集",
        "url": None,
        "published_at": "2026-11-30",
        "accessed_at": "2026-12-06",
        "status": "partial",
    },
    {
        "id": "SRC-DEMO-SURVEY",
        "name": "SF Global Insight multilingual survey simulation",
        "data_type": "simulated",
        "institution": "内部演示数据集",
        "url": None,
        "published_at": "2026-11-30",
        "accessed_at": "2026-12-07",
        "status": "partial",
    },
    {
        "id": "SRC-DEMO-COMP",
        "name": "Competitor benchmark simulation",
        "data_type": "simulated",
        "institution": "内部演示数据集",
        "url": None,
        "published_at": "2026-11-30",
        "accessed_at": "2026-12-06",
        "status": "partial",
    },
    {
        "id": "SRC-SF-INTL",
        "name": "SF International official website",
        "data_type": "real_public",
        "institution": "SF International",
        "url": "https://www.sf-international.com/",
        "published_at": None,
        "accessed_at": "2026-12-06",
        "status": "valid",
    },
    {
        "id": "SRC-DHL-MY",
        "name": "DHL Express Malaysia",
        "data_type": "real_public",
        "institution": "DHL",
        "url": "https://www.dhl.com/my-en/home/express.html",
        "published_at": None,
        "accessed_at": "2026-12-06",
        "status": "valid",
    },
    {
        "id": "SRC-FEDEX-MY",
        "name": "FedEx Malaysia",
        "data_type": "real_public",
        "institution": "FedEx",
        "url": "https://www.fedex.com/en-my/home.html",
        "published_at": None,
        "accessed_at": "2026-12-06",
        "status": "valid",
    },
    {
        "id": "SRC-JT-MY",
        "name": "J&T Express Malaysia",
        "data_type": "real_public",
        "institution": "J&T Express",
        "url": "https://www.jtexpress.my/",
        "published_at": None,
        "accessed_at": "2026-12-06",
        "status": "valid",
    },
    {
        "id": "SRC-NINJA-MY",
        "name": "Ninja Van Malaysia",
        "data_type": "real_public",
        "institution": "Ninja Van",
        "url": "https://www.ninjavan.co/en-my",
        "published_at": None,
        "accessed_at": "2026-12-06",
        "status": "valid",
    },
]


COMPETITORS = [
    {
        "id": "DHL-MY",
        "name": "DHL Express",
        "positioning": "全球高端时效网络",
        "service_scope": "全球门到门国际快递，覆盖马来西亚主要城市",
        "product_types": "国际快递 / 跨境电商服务",
        "price_index": 91,
        "transit_index": 92,
        "coverage_index": 95,
        "reputation_index": 90,
        "target_customer": "中大型企业、高时效件",
        "target_customer_types": "local_seller,china_seller",
        "advantage": "全球网络与高端品牌认知",
        "source_id": "SRC-DHL-MY",
        "public_fact": "官网提供马来西亚国际快递服务与在线查询。",
        "data_type": "mixed",
    },
    {
        "id": "FEDEX-MY",
        "name": "FedEx",
        "positioning": "国际网络与 B2B 履约",
        "service_scope": "马来西亚主要城市国际快递服务",
        "product_types": "国际快递 / 重货 / 电商履约",
        "price_index": 86,
        "transit_index": 88,
        "coverage_index": 90,
        "reputation_index": 84,
        "target_customer": "跨境企业、制造业与贸易商",
        "target_customer_types": "local_seller,china_seller",
        "advantage": "航空网络和 B2B 客户基础",
        "source_id": "SRC-FEDEX-MY",
        "public_fact": "官网提供马来西亚寄件、查询和服务入口。",
        "data_type": "mixed",
    },
    {
        "id": "JT-MY",
        "name": "J&T Express",
        "positioning": "电商包裹与高性价比",
        "service_scope": "马来西亚电商与本地派送网络",
        "product_types": "电商小包 / 本地配送",
        "price_index": 48,
        "transit_index": 66,
        "coverage_index": 82,
        "reputation_index": 70,
        "target_customer": "电商卖家、平台商家与轻小件客户",
        "target_customer_types": "local_seller,china_seller,individual",
        "advantage": "价格灵活、电商件覆盖广",
        "source_id": "SRC-JT-MY",
        "public_fact": "官网提供马来西亚寄件、网点及物流查询入口。",
        "data_type": "mixed",
    },
    {
        "id": "NINJA-MY",
        "name": "Ninja Van",
        "positioning": "电商履约与本地配送",
        "service_scope": "马来西亚电商物流与派送服务",
        "product_types": "电商履约 / 末端配送 / 退货",
        "price_index": 57,
        "transit_index": 74,
        "coverage_index": 86,
        "reputation_index": 76,
        "target_customer": "电商平台、品牌卖家、本地商户",
        "target_customer_types": "local_seller,china_seller,individual",
        "advantage": "电商系统集成与末端服务",
        "source_id": "SRC-NINJA-MY",
        "public_fact": "官网提供马来西亚电商物流、商家服务入口。",
        "data_type": "mixed",
    },
]


LANGUAGES = {
    "SGP": [("en", 118), ("zh", 55), ("ms", 20), ("vi", 7)],
    "MYS": [("en", 94), ("ms", 91), ("zh", 10), ("vi", 5)],
    "VNM": [("vi", 141), ("en", 42), ("zh", 12), ("ms", 5)],
}


FEEDBACK_TEMPLATES = {
    "en": [
        ("Delivery was fast, but the shipping fee was too expensive for small orders.", "delivery", "positive", "价格透明度与稳定时效", "price", "negative", "高性价比分层套餐"),
        ("Customs clearance was smooth and the tracking updates were clear.", "clearance", "positive", "可预测清关", "tracking", "positive", "清关可视化服务"),
        ("Tracking stopped updating for three days during the weekend.", "tracking", "negative", "物流轨迹及时更新", "delivery", "negative", "主动异常通知"),
        ("Customer service answered quickly, but the delivery estimate changed twice.", "customer_service", "positive", "稳定承诺时效", "delivery", "negative", "承诺时效与客服闭环"),
        ("The parcel arrived safely and packaging was well protected.", "security", "positive", "货损保障", "delivery", "positive", "全程保障型跨境快递"),
        ("The price is competitive, but clearance documents are difficult to prepare.", "price", "positive", "简化清关资料", "clearance", "negative", "清关辅导与资料预审"),
        ("Weekend delivery fees are much higher than the weekday quote.", "price", "negative", "透明周末派送价格", "delivery", "negative", "周末派送套餐"),
        ("Fast pickup, clear invoice, and the account manager responds quickly.", "pickup", "positive", "稳定揽收", "customer_service", "positive", "企业专属客户经理"),
        ("The shipment was delayed and nobody informed us before the promised deadline.", "delivery", "negative", "异常主动通知", "customer_service", "negative", "延误预警服务"),
        ("Competitive price and acceptable transit time for regular restocking.", "price", "positive", "补货成本可预测", "delivery", "positive", "定期补货套餐"),
    ],
    "ms": [
        ("Penghantaran pantas dan mudah dijejak, tetapi kos penghantaran agak tinggi untuk pesanan kecil.", "delivery", "positive", " kos stabil untuk pesanan kecil", "price", "negative", "Pakej penghantaran berperingkat"),
        ("Proses pelepasan kastam lancar dan dokumen diterima dengan jelas.", "clearance", "positive", "Proses kastam mudah", "documentation", "positive", "Semakan dokumen kastam"),
        ("Status penghantaran tidak dikemas kini selama beberapa hari dan pelanggan saya bertanya.", "tracking", "negative", "Makluman status yang tepat", "delivery", "negative", "Notifikasi masa nyata"),
        ("Harga kompetitif untuk penghantaran biasa, tetapi masa penghantaran berubah pada musim sibuk.", "price", "positive", "Masa penghantaran yang stabil", "delivery", "negative", "Jaminan masa penghantaran"),
        ("Pek dibungkus dengan baik dan tiba dalam keadaan selamat.", "security", "positive", "Perlindungan barang", "delivery", "positive", "Perkhidmatan perlindungan penuh"),
        ("Kakitangan perkhidmatan pelanggan membantu, tetapi bayaran tambahan tidak dijelaskan lebih awal.", "customer_service", "positive", "Harga telus", "price", "negative", "Sebut harga lengkap"),
        ("Penghantaran hujung minggu jauh lebih mahal daripada hari biasa.", "price", "negative", "Pilihan kos hujung minggu", "delivery", "negative", "Pakej hujung minggu"),
        ("Pengambilan pantas dan penyelesaian kastam lebih baik daripada pembekal sebelumnya.", "pickup", "positive", "Operasi yang stabil", "clearance", "positive", "Penyelesaian kastam dipercepat"),
        ("Barang lewat tiba tetapi tiada notifikasi awal daripada pasukan operasi.", "delivery", "negative", "Notifikasi awal", "customer_service", "negative", "Amaran kelewatan"),
        ("Untuk penghantaran berkala ke Malaysia, harga dan masa boleh diterima.", "price", "positive", "Kos penghantaran tetap", "delivery", "positive", "Pakej penghantaran berkala"),
    ],
    "zh": [
        ("清关速度比预期快，客服响应也很及时，但周末派送费用偏高。", "clearance", "positive", "清关稳定与费用透明", "price", "negative", "周末派送与清关套餐"),
        ("物流轨迹更新及时，包裹包装也很好。", "tracking", "positive", "全程追踪", "security", "positive", "可视化保障服务"),
        ("价格有竞争力，但补货旺季的时效波动比较大。", "price", "positive", "旺季稳定补货", "delivery", "negative", "旺季优先舱位"),
        ("客服处理问题很专业，不过清关资料要求比较复杂。", "customer_service", "positive", "简化清关材料", "clearance", "negative", "清关预审辅导"),
        ("派送时间比承诺晚了两天，期间没有主动通知。", "delivery", "negative", "异常主动提醒", "customer_service", "negative", "时效预警服务"),
        ("揽收很快，账单也很清楚，适合我们的固定补货。", "pickup", "positive", "稳定揽收", "price", "positive", "定期补货套餐"),
        ("小批量试单的运费太贵，希望能有更灵活的起运门槛。", "price", "negative", "低起运量方案", "delivery", "neutral", "小卖家阶梯套餐"),
        ("货物安全到达，整体体验不错。", "security", "positive", "货损保障", "delivery", "positive", "标准保障服务"),
        ("相比其他品牌，价格稍高，但清关更省心。", "clearance", "positive", "清关确定性", "price", "negative", "高确定性清关产品"),
        ("客服回复及时，退件流程还可以更简单。", "customer_service", "positive", "简化退件", "returns", "negative", "退件一体化"),
    ],
    "vi": [
        ("Giao hàng nhanh nhưng phí vận chuyển khá cao với đơn nhỏ.", "delivery", "positive", "Chi phí ổn định cho đơn nhỏ", "price", "negative", "Gói vận chuyển theo bậc"),
        ("Thông quan thuận lợi và nhân viên giải thích giấy tờ rõ ràng.", "clearance", "positive", "Thủ tục thông quan rõ ràng", "customer_service", "positive", "Hỗ trợ chứng từ thông quan"),
        ("Theo dõi vận đơn bị dừng cập nhật nhiều ngày.", "tracking", "negative", "Cập nhật trạng thái liên tục", "delivery", "negative", "Thông báo chủ động"),
        ("Giá cạnh tranh nhưng thời gian giao hàng thay đổi trong mùa cao điểm.", "price", "positive", "Thời gian giao hàng ổn định", "delivery", "negative", "Ưu tiên mùa cao điểm"),
        ("Hàng được đóng gói cẩn thận và không bị hư hỏng.", "security", "positive", "Bảo vệ hàng hóa", "delivery", "positive", "Dịch vụ bảo đảm"),
        ("Phụ phí cuối tuần chưa được báo rõ khi đặt dịch vụ.", "price", "negative", "Báo giá minh bạch", "delivery", "negative", "Bảng giá trọn gói"),
        ("Nhân viên chăm sóc khách hàng phản hồi nhanh và xử lý tốt.", "customer_service", "positive", "Hỗ trợ nhanh", "returns", "positive", "Quản lý tài khoản doanh nghiệp"),
        ("Lấy hàng nhanh nhưng dự báo ngày đến chưa chính xác.", "pickup", "positive", "Thời gian giao hàng dự đoán", "delivery", "negative", "Cam kết thời gian"),
        ("Dịch vụ đáng tin cậy cho việc nhập hàng định kỳ từ Trung Quốc.", "security", "positive", "Nhập hàng định kỳ", "clearance", "positive", "Gói nhập hàng định kỳ"),
        ("Tôi muốn có thêm lựa chọn vận chuyển tiết kiệm cho đơn hàng nhỏ.", "price", "negative", "Lựa chọn tiết kiệm", "delivery", "neutral", "Gói tiết kiệm cho người bán nhỏ"),
    ],
}

FEEDBACK_TRANSLATIONS = {
    "en": [
        "配送很快，但对于小批量订单，运费过高。",
        "清关很顺利，物流轨迹更新也很清晰。",
        "周末期间物流轨迹连续三天没有更新。",
        "客服回复很快，但承诺的配送时间变更了两次。",
        "包裹安全送达，包装保护得很好。",
        "价格有竞争力，但清关资料准备起来比较复杂。",
        "周末派送费用明显高于工作日报价。",
        "揽收很快，账单清晰，客户经理响应也很及时。",
        "货物延误了，而且在承诺时限前没有收到任何通知。",
        "价格有竞争力，常规补货的运输时效也可以接受。",
    ],
    "ms": [
        "配送快速且轨迹清晰，但小批量订单的运费偏高。",
        "清关流程顺畅，所需资料说明清楚。",
        "物流状态连续几天没有更新，我的客户一直在询问。",
        "常规寄件价格有竞争力，但旺季配送时间波动较大。",
        "包裹包装良好，并安全送达。",
        "客服人员愿意帮忙，但附加费用没有提前说明。",
        "周末配送费用远高于工作日。",
        "揽收快速，清关处理也比之前的服务商更好。",
        "货物晚到，但运营团队没有提前通知。",
        "对于定期运往马来西亚的货物，价格和时效都可以接受。",
    ],
    "zh": [
        "清关速度比预期快，客服响应也很及时，但周末派送费用偏高。",
        "物流轨迹更新及时，包裹包装也很好。",
        "价格有竞争力，但补货旺季的时效波动比较大。",
        "客服处理问题很专业，不过清关资料要求比较复杂。",
        "派送时间比承诺晚了两天，期间没有主动通知。",
        "揽收很快，账单也很清楚，适合我们的固定补货。",
        "小批量试单的运费太贵，希望能有更灵活的起运门槛。",
        "货物安全到达，整体体验不错。",
        "相比其他品牌，价格稍高，但清关更省心。",
        "客服回复及时，退件流程还可以更简单。",
    ],
    "vi": [
        "配送很快，但小批量订单的运费较高。",
        "清关顺利，工作人员对文件的说明也很清楚。",
        "物流轨迹连续几天没有更新。",
        "价格有竞争力，但旺季配送时间变化较大。",
        "货物包装仔细，运输过程中没有损坏。",
        "预订服务时，周末附加费没有提前说明。",
        "客服回复迅速，处理结果也很好。",
        "揽收很快，但预计送达日期不够准确。",
        "对于从中国定期进货的业务，这项服务比较可靠。",
        "希望为小批量订单提供更经济的运输方案。",
    ],
}

TYPE_TOPIC_BIAS = {
    "local_seller": [0, 1, 3, 4, 5, 7, 9],
    "china_seller": [1, 2, 3, 4, 7, 8],
    "individual": [0, 2, 4, 6, 8, 9],
}

REVIEW_VARIATIONS = {
    "en": [
        "This matters for our regular weekly shipments.",
        "The overall experience is mostly consistent.",
        "Clear information would make the service easier to use.",
        "The current process works, but there is room to improve.",
    ],
    "ms": [
        "Ini penting untuk penghantaran mingguan kami.",
        "Pengalaman keseluruhan kebanyakannya konsisten.",
        "Maklumat yang jelas akan memudahkan penggunaan perkhidmatan.",
        "Proses sekarang boleh digunakan tetapi masih boleh diperbaiki.",
    ],
    "zh": [
        "这对我们的每周固定发货很重要。",
        "整体体验基本稳定。",
        "如果信息更清楚，使用起来会更方便。",
        "现在的流程可以用，但还有改进空间。",
    ],
    "vi": [
        "Điều này quan trọng với các lô hàng định kỳ của chúng tôi.",
        "Trải nghiệm tổng thể khá ổn định.",
        "Thông tin rõ ràng hơn sẽ giúp sử dụng dịch vụ dễ dàng hơn.",
        "Quy trình hiện tại dùng được nhưng vẫn có thể cải thiện.",
    ],
}

SURVEY_OPEN_TEXT = {
    "en": [
        "I need more predictable customs clearance and transparent surcharges.",
        "Reliable transit time matters more than the lowest price for our peak season.",
        "Clear tracking and fast customer support would increase our willingness to switch.",
        "We prefer a tiered account plan that matches monthly shipment volume.",
    ],
    "ms": [
        "Saya memerlukan pelepasan kastam yang lebih mudah dijangka dan caj tambahan yang telus.",
        "Masa penghantaran yang stabil lebih penting daripada harga paling rendah pada musim sibuk.",
        "Penjejakan yang jelas dan sokongan pelanggan yang pantas akan meningkatkan minat untuk bertukar.",
        "Kami lebih suka pelan akaun berperingkat mengikut jumlah penghantaran bulanan.",
    ],
    "zh": [
        "我们需要更可预测的清关时间和透明的附加费用。",
        "旺季时稳定时效比最低价格更重要。",
        "清晰的追踪和快速客服会提高我们切换品牌的意愿。",
        "希望有按月度寄件量设计的阶梯型企业套餐。",
    ],
    "vi": [
        "Tôi cần thời gian thông quan dễ dự đoán và phụ phí minh bạch hơn.",
        "Thời gian vận chuyển ổn định quan trọng hơn giá thấp nhất trong mùa cao điểm.",
        "Theo dõi rõ ràng và hỗ trợ nhanh sẽ tăng khả năng chuyển sang thương hiệu mới.",
        "Chúng tôi muốn gói tài khoản theo bậc phù hợp với sản lượng hàng tháng.",
    ],
}


TRANSIT = {
    "en": "Translation: ",
    "ms": "Terjemahan: ",
    "zh": "原始反馈：",
    "vi": "Bản dịch: ",
}


def weighted_type(country: str) -> str:
    weights = {
        "SGP": [0.34, 0.56, 0.10],
        "MYS": [0.50, 0.32, 0.18],
        "VNM": [0.56, 0.30, 0.14],
    }[country]
    return random.choices(["local_seller", "china_seller", "individual"], weights=weights, k=1)[0]


def month_keys() -> list[str]:
    # Fixed twelve-month window immediately preceding the data cut-off.
    return [
        "2025-12", "2026-01", "2026-02", "2026-03", "2026-04", "2026-05",
        "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11",
    ]


def month_end(month: str) -> str:
    year, mm = map(int, month.split("-"))
    return date(year, mm, calendar.monthrange(year, mm)[1]).isoformat()


def round_range(value: tuple[float, float], digits: int = 2) -> float:
    return round(random.uniform(*value), digits)


def create_schema(conn: sqlite3.Connection) -> None:
    conn.executescript(
        """
        PRAGMA journal_mode=WAL;
        DROP TABLE IF EXISTS source_registry;
        DROP TABLE IF EXISTS evidence_items;
        DROP TABLE IF EXISTS market_metrics;
        DROP TABLE IF EXISTS market_history;
        DROP TABLE IF EXISTS customers;
        DROP TABLE IF EXISTS customer_monthly;
        DROP TABLE IF EXISTS feedbacks;
        DROP TABLE IF EXISTS feedback_aspects;
        DROP TABLE IF EXISTS competitors;
        DROP TABLE IF EXISTS analysis_scores;
        DROP TABLE IF EXISTS segment_results;
        DROP TABLE IF EXISTS analysis_runs;
        DROP TABLE IF EXISTS survey_responses;
        DROP TABLE IF EXISTS ai_runs;
        DROP TABLE IF EXISTS impact_scenarios;

        CREATE TABLE source_registry (
            source_id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            data_type TEXT NOT NULL,
            institution TEXT NOT NULL,
            url TEXT,
            published_at TEXT,
            accessed_at TEXT NOT NULL,
            status TEXT NOT NULL
        );

        CREATE TABLE evidence_items (
            evidence_id TEXT PRIMARY KEY,
            source_id TEXT NOT NULL,
            title TEXT NOT NULL,
            metric_key TEXT,
            country_code TEXT,
            period TEXT,
            value_text TEXT,
            unit TEXT,
            definition TEXT,
            excerpt TEXT,
            locator TEXT,
            data_type TEXT NOT NULL,
            quality_status TEXT NOT NULL,
            review_status TEXT NOT NULL,
            FOREIGN KEY (source_id) REFERENCES source_registry(source_id)
        );

        CREATE TABLE market_metrics (
            country_code TEXT NOT NULL,
            metric_key TEXT NOT NULL,
            metric_zh TEXT NOT NULL,
            metric_en TEXT NOT NULL,
            value REAL,
            unit TEXT NOT NULL,
            period TEXT NOT NULL,
            data_type TEXT NOT NULL,
            quality_status TEXT NOT NULL,
            evidence_id TEXT NOT NULL,
            PRIMARY KEY (country_code, metric_key)
        );

        CREATE TABLE market_history (
            country_code TEXT NOT NULL,
            year INTEGER NOT NULL,
            ecommerce_gmv_bn REAL NOT NULL,
            logistics_market_bn REAL NOT NULL,
            data_type TEXT NOT NULL,
            PRIMARY KEY (country_code, year)
        );

        CREATE TABLE customers (
            customer_id TEXT PRIMARY KEY,
            country_code TEXT NOT NULL,
            origin_country_code TEXT NOT NULL,
            customer_type TEXT NOT NULL,
            industry TEXT NOT NULL,
            region TEXT NOT NULL,
            product_type TEXT NOT NULL,
            lane TEXT NOT NULL,
            tenure_months INTEGER NOT NULL,
            segment_label TEXT NOT NULL,
            price_sensitivity REAL NOT NULL,
            speed_priority REAL NOT NULL,
            customs_priority REAL NOT NULL,
            enterprise_origin TEXT NOT NULL,
            company_size TEXT NOT NULL,
            business_scenario TEXT NOT NULL,
            customer_role TEXT NOT NULL
        );

        CREATE TABLE customer_monthly (
            customer_id TEXT NOT NULL,
            month TEXT NOT NULL,
            revenue_usd REAL NOT NULL,
            orders INTEGER NOT NULL,
            avg_order_value REAL NOT NULL,
            repurchase_rate REAL NOT NULL,
            complaint_rate REAL NOT NULL,
            delay_rate REAL NOT NULL,
            satisfaction REAL NOT NULL,
            data_type TEXT NOT NULL,
            evidence_id TEXT NOT NULL,
            PRIMARY KEY (customer_id, month),
            FOREIGN KEY (customer_id) REFERENCES customers(customer_id)
        );

        CREATE TABLE feedbacks (
            feedback_id TEXT PRIMARY KEY,
            customer_id TEXT,
            country_code TEXT NOT NULL,
            customer_type TEXT NOT NULL,
            feedback_at TEXT NOT NULL,
            language TEXT NOT NULL,
            raw_text TEXT NOT NULL,
            translated_text TEXT NOT NULL,
            overall_sentiment TEXT NOT NULL,
            severity TEXT NOT NULL,
            competitor_mention TEXT,
            review_status TEXT NOT NULL,
            analysis_method TEXT NOT NULL,
            data_type TEXT NOT NULL,
            evidence_id TEXT NOT NULL,
            star_rating INTEGER NOT NULL,
            brand TEXT NOT NULL,
            source_name TEXT NOT NULL
        );

        CREATE TABLE feedback_aspects (
            aspect_id INTEGER PRIMARY KEY AUTOINCREMENT,
            feedback_id TEXT NOT NULL,
            topic TEXT NOT NULL,
            service_stage TEXT NOT NULL,
            sentiment TEXT NOT NULL,
            need_label TEXT NOT NULL,
            evidence_span TEXT NOT NULL,
            FOREIGN KEY (feedback_id) REFERENCES feedbacks(feedback_id)
        );

        CREATE TABLE competitors (
            competitor_id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            positioning TEXT NOT NULL,
            service_scope TEXT NOT NULL,
            product_types TEXT NOT NULL,
            price_index INTEGER NOT NULL,
            transit_index INTEGER NOT NULL,
            coverage_index INTEGER NOT NULL,
            reputation_index INTEGER NOT NULL,
            target_customer TEXT NOT NULL,
            target_customer_types TEXT NOT NULL,
            advantage TEXT NOT NULL,
            source_id TEXT NOT NULL,
            public_fact TEXT NOT NULL,
            data_type TEXT NOT NULL,
            evidence_id TEXT NOT NULL
        );

        CREATE TABLE analysis_scores (
            country_code TEXT NOT NULL,
            demand INTEGER NOT NULL,
            growth INTEGER NOT NULL,
            competition_space INTEGER NOT NULL,
            capability_fit INTEGER NOT NULL,
            feasibility INTEGER NOT NULL,
            total INTEGER NOT NULL,
            completeness INTEGER NOT NULL,
            PRIMARY KEY (country_code)
        );

        CREATE TABLE survey_responses (
            respondent_id TEXT PRIMARY KEY,
            customer_id TEXT,
            country_code TEXT NOT NULL,
            customer_type TEXT NOT NULL,
            language TEXT NOT NULL,
            submitted_at TEXT NOT NULL,
            region TEXT NOT NULL,
            customer_role TEXT NOT NULL,
            company_size TEXT NOT NULL,
            business_scenario TEXT NOT NULL,
            monthly_shipments INTEGER NOT NULL,
            monthly_logistics_spend_usd REAL NOT NULL,
            price_importance REAL NOT NULL,
            speed_importance REAL NOT NULL,
            security_importance REAL NOT NULL,
            customs_importance REAL NOT NULL,
            tracking_importance REAL NOT NULL,
            price_satisfaction REAL NOT NULL,
            speed_satisfaction REAL NOT NULL,
            security_satisfaction REAL NOT NULL,
            customs_satisfaction REAL NOT NULL,
            tracking_satisfaction REAL NOT NULL,
            wtp_standard_usd REAL NOT NULL,
            nps INTEGER NOT NULL,
            preferred_channel TEXT NOT NULL,
            open_text TEXT NOT NULL,
            translated_text TEXT NOT NULL,
            data_type TEXT NOT NULL,
            evidence_id TEXT NOT NULL
        );

        CREATE TABLE analysis_runs (
            run_id TEXT PRIMARY KEY,
            country_code TEXT NOT NULL,
            customer_type TEXT NOT NULL,
            time_start TEXT NOT NULL,
            time_end TEXT NOT NULL,
            features_json TEXT NOT NULL,
            k INTEGER NOT NULL,
            pca_components INTEGER NOT NULL,
            metrics_json TEXT NOT NULL,
            result_json TEXT NOT NULL,
            code_version TEXT NOT NULL,
            status TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE segment_results (
            run_id TEXT NOT NULL,
            customer_id TEXT NOT NULL,
            cluster_id INTEGER NOT NULL,
            pca_x REAL NOT NULL,
            pca_y REAL NOT NULL,
            PRIMARY KEY (run_id, customer_id)
        );

        CREATE TABLE ai_runs (
            run_id TEXT PRIMARY KEY,
            task_type TEXT NOT NULL,
            mode TEXT NOT NULL,
            model_name TEXT,
            status TEXT NOT NULL,
            latency_ms INTEGER,
            input_json TEXT,
            output_json TEXT,
            created_at TEXT NOT NULL
        );

        CREATE TABLE impact_scenarios (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            scenario_type TEXT NOT NULL,
            inputs_json TEXT NOT NULL,
            outputs_json TEXT NOT NULL,
            formula_version TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE INDEX idx_evidence_country ON evidence_items(country_code, quality_status);
        CREATE INDEX idx_customer_country_type ON customers(country_code, customer_type);
        CREATE INDEX idx_feedback_country_type ON feedbacks(country_code, customer_type);
        CREATE INDEX idx_feedback_language ON feedbacks(language);
        CREATE INDEX idx_survey_country_type ON survey_responses(country_code, customer_type);
        """
    )


def add_evidence(
    conn: sqlite3.Connection,
    evidence_id: str,
    source_id: str,
    title: str,
    metric_key: str | None,
    country_code: str | None,
    period: str | None,
    value_text: str | None,
    unit: str | None,
    definition: str | None,
    excerpt: str,
    locator: str,
    data_type: str,
    quality_status: str = "valid",
    review_status: str = "approved",
) -> None:
    conn.execute(
        """
        INSERT INTO evidence_items
        (evidence_id, source_id, title, metric_key, country_code, period, value_text,
         unit, definition, excerpt, locator, data_type, quality_status, review_status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            evidence_id, source_id, title, metric_key, country_code, period, value_text,
            unit, definition, excerpt, locator, data_type, quality_status, review_status,
        ),
    )


def seed_market(conn: sqlite3.Connection) -> None:
    for source in SOURCES:
        conn.execute(
            """
            INSERT INTO source_registry
            (source_id, name, data_type, institution, url, published_at, accessed_at, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (source["id"], source["name"], source["data_type"], source["institution"], source["url"],
             source["published_at"], source["accessed_at"], source["status"]),
        )

    add_evidence(
        conn,
        "EV-SF-CAP-01",
        "SRC-SF-INTL",
        "SF International public service scope",
        "capability_scope",
        None,
        "2026-12-06",
        None,
        None,
        None,
        "SF International official website presents international express, e-commerce logistics, warehousing and freight service scenarios.",
        "official-homepage",
        "real_public",
        "valid",
        "approved",
    )

    metric_meta = [
        ("gdp_usd", "GDP", "GDP", "", "real_public", "SRC-WB-GDP", "val", "World Bank current US$ GDP, 2024."),
        ("trade_pct_gdp", "贸易占 GDP 比重", "Trade (% of GDP)", "%", "real_public", "SRC-WB-TRADE", None, "World Bank trade share of GDP, 2024."),
        ("ecommerce_gmv_bn", "电商 GMV 规模", "E-commerce GMV", "USD bn", "simulated", "SRC-ECONOMY-SEA", None, "演示市场估算，以公开行业方向校准，不代表报告原值。"),
        ("ecommerce_growth", "电商增长率", "E-commerce growth", "%", "simulated", "SRC-ECONOMY-SEA", None, "演示市场增长率，不用于引用报告原值。"),
        ("logistics_market_bn", "跨境物流市场规模", "Cross-border logistics market", "USD bn", "simulated", "SRC-ECONOMY-SEA", None, "演示市场规模估算，可能包含跨境与履约相关支出。"),
        ("logistics_growth", "物流市场增长率", "Logistics market growth", "%", "simulated", "SRC-ECONOMY-SEA", None, "演示增长率估算，不代表公开报告原值。"),
        ("cross_border_bn", "跨境贸易物流规模", "Cross-border trade logistics", "USD bn", "simulated", "SRC-ECONOMY-SEA", None, "演示用跨境贸易物流规模。"),
        ("readiness", "物流基础设施水平", "Logistics readiness", "index", "simulated", "SRC-DEMO-COMP", None, "演示用 0–100 物流成熟度指数。"),
        ("competition_intensity", "竞争强度", "Competition intensity", "index", "simulated", "SRC-DEMO-COMP", None, "演示用 0–100 竞争压力代理指标。"),
        ("sf_revenue_m_usd", "顺丰业务收入", "SF revenue", "USD m", "simulated", "SRC-DEMO-OPS", None, "模拟经营数据集中的最近 12 个月收入聚合。"),
        ("sf_orders_k", "订单量", "Order volume", "k orders", "simulated", "SRC-DEMO-OPS", None, "模拟经营数据集中的最近 12 个月订单聚合。"),
        ("customers", "客户实体数", "Customers", "customers", "simulated", "SRC-DEMO-OPS", None, "模拟客户实体的最近活跃数量。"),
        ("satisfaction", "客户满意度", "Customer satisfaction", "/ 5", "simulated", "SRC-DEMO-VOC", None, "模拟反馈与客户经营数据的客户满意度。"),
    ]

    for code, data in COUNTRIES.items():
        for key, zh, en, unit, dtype, source, _, definition in metric_meta:
            value = data[key]
            period = "2024" if key in {"gdp_usd", "trade_pct_gdp"} else "2026-11"
            ev_id = f"EV-MKT-{code}-{key.upper()}"
            if unit == "":
                unit = "USD"
            add_evidence(
                conn, ev_id, source, en, key, code, period,
                str(value), unit, definition,
                f"{en} for {code}: {value} {unit}",
                "demo-snapshot", dtype,
                "valid" if dtype == "real_public" else "partial",
                "approved",
            )
            conn.execute(
                """
                INSERT INTO market_metrics
                (country_code, metric_key, metric_zh, metric_en, value, unit, period,
                 data_type, quality_status, evidence_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (code, key, zh, en, value, unit, period, dtype,
                 "valid" if dtype == "real_public" else "partial", ev_id),
            )

        history = {
            "SGP": [9.2, 9.8, 10.5, 11.2, 12.4],
            "MYS": [18.5, 20.2, 22.7, 25.1, 28.0],
            "VNM": [14.4, 16.6, 19.1, 22.3, 25.0],
        }[code]
        logistics = {
            "SGP": [5.0, 5.2, 5.5, 5.8, 6.2],
            "MYS": [6.4, 7.0, 7.8, 8.7, 9.6],
            "VNM": [5.5, 6.2, 7.0, 7.9, 8.9],
        }[code]
        for idx, year in enumerate(range(2022, 2027)):
            conn.execute(
                "INSERT INTO market_history VALUES (?, ?, ?, ?, ?)",
                (code, year, history[idx], logistics[idx], "simulated"),
            )

    # The relative score is deterministic and documented in the product UI.
    conn.executemany(
        "INSERT INTO analysis_scores VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [
            ("SGP", 55, 47, 36, 92, 86, 59, 82),
            ("MYS", 74, 72, 78, 84, 73, 77, 92),
            ("VNM", 69, 88, 82, 73, 64, 75, 78),
        ],
    )

    for comp in COMPETITORS:
        evidence_id = f"EV-COMP-{comp['id']}"
        add_evidence(
            conn, evidence_id, comp["source_id"], f"{comp['name']} official service fact",
            "competitor_offering", "MYS", "2026-12-06", None, None, None,
            comp["public_fact"], "official-homepage",
            "real_public", "valid", "approved",
        )
        conn.execute(
            """
            INSERT INTO competitors VALUES
            (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                comp["id"], comp["name"], comp["positioning"], comp["service_scope"],
                comp["product_types"], comp["price_index"], comp["transit_index"],
                comp["coverage_index"], comp["reputation_index"], comp["target_customer"],
                comp["target_customer_types"], comp["advantage"], comp["source_id"],
                comp["public_fact"], comp["data_type"], evidence_id,
            ),
        )


def seed_customers(conn: sqlite3.Connection) -> list[dict]:
    customers: list[dict] = []
    months = month_keys()
    regions = ["巴生谷", "柔佛", "槟城", "沙巴", "砂拉越"]
    for country, data in COUNTRIES.items():
        for index in range(1, data["customers"] + 1):
            ctype = weighted_type(country)
            if ctype == "individual":
                industry = "personal"
                origin = country
            elif ctype == "china_seller":
                industry = random.choice(["ecommerce", "brand_export", "electronics", "fashion"])
                origin = "CHN"
            else:
                industry = random.choice(["ecommerce", "distribution", "electronics", "fashion"])
                origin = country
            customer_id = f"CUS-{country}-{index:03d}"
            product_weights = {
                "local_seller": [0.24, 0.56, 0.14, 0.06],
                "china_seller": [0.18, 0.63, 0.12, 0.07],
                "individual": [0.72, 0.28, 0.0, 0.0],
            }[ctype]
            product = random.choices(PRODUCTS, weights=product_weights)[0]
            regional = regions[(index - 1) % len(regions)] if country == "MYS" else "核心都会区"
            customer = {
                "customer_id": customer_id,
                "country_code": country,
                "origin_country_code": origin,
                "customer_type": ctype,
                "industry": industry,
                "region": regional,
                "product_type": product,
                "lane": LANES[country],
                "tenure_months": random.randint(3, 54),
                "segment_label": "",
                "price_sensitivity": round(random.uniform(*CUSTOMER_TYPES[ctype]["price_sensitivity"]), 2),
                "speed_priority": round(random.uniform(*CUSTOMER_TYPES[ctype]["speed_priority"]), 2),
                "customs_priority": round(random.uniform(*CUSTOMER_TYPES[ctype]["customs_priority"]), 2),
                "enterprise_origin": {
                    "local_seller": "local",
                    "china_seller": "china",
                    "individual": "consumer",
                }[ctype],
                "company_size": (
                    "individual" if ctype == "individual"
                    else random.choices(["small", "medium", "large"], weights=[0.56, 0.33, 0.11])[0]
                ),
                "business_scenario": (
                    "local_delivery" if product == "cross_border_express" and ctype == "individual"
                    else random.choices(
                        ["local", "cross_border", "supply_chain"],
                        weights=[0.24, 0.59, 0.17],
                    )[0]
                ),
                "customer_role": (
                    "consumer_sender" if ctype == "individual"
                    else random.choice(["shipper", "purchasing_decision_maker", "local_recipient"])
                ),
            }

            config = CUSTOMER_TYPES[ctype]
            base_revenue = random.uniform(*config["base_revenue"])
            if country == "SGP":
                base_revenue *= 1.12
            elif country == "VNM":
                base_revenue *= 0.90
            revenue_values: list[float] = []
            orders_values: list[int] = []
            for month_index, month in enumerate(months):
                seasonality = 1 + 0.07 * (month_index >= 9) + 0.035 * ((month_index + country.__len__()) % 4 - 1.5)
                trend = random.uniform(1 - config["growth"][0] / 2, 1 + config["growth"][1])
                revenue = max(20, base_revenue * seasonality * trend * random.uniform(0.87, 1.14))
                orders = max(1, round(base_revenue / random.uniform(*config["aov"]) * seasonality * random.uniform(0.80, 1.20)))
                customer_month_revenue = revenue
                avg_order = customer_month_revenue / orders
                evidence_id = f"EV-CUST-{country}-{index:03d}-{month}"
                add_evidence(
                    conn, evidence_id, "SRC-DEMO-OPS",
                    f"{customer_id} monthly aggregate", "customer_monthly_revenue",
                    country, month, f"{revenue:.2f}", "USD",
                    "模拟客户月度收入与订单聚合，不表示真实顺丰经营数据。",
                    f"Customer {customer_id}, month {month}, revenue USD {revenue:.2f}, orders {orders}.",
                    f"customer_monthly:{customer_id}:{month}", "simulated", "valid", "approved",
                )
                conn.execute(
                    """
                    INSERT INTO customer_monthly VALUES
                    (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        customer_id, month, customer_month_revenue, orders, avg_order,
                        random.uniform(*config["repurchase"]), random.uniform(*config["complaint_rate"]),
                        random.uniform(*config["delay_rate"]), random.uniform(*config["satisfaction"]),
                        "simulated", evidence_id,
                    ),
                )
                revenue_values.append(customer_month_revenue)
                orders_values.append(orders)

            total_revenue = sum(revenue_values)
            total_orders = sum(orders_values)
            if total_revenue >= 210_000 and total_orders >= 1_000:
                segment = "高频高值"
            elif total_revenue >= 105_000:
                segment = "核心贡献"
            elif orders_values[-1] > orders_values[0] * 1.12:
                segment = "高潜成长"
            else:
                segment = "培育激活"
            customer["segment_label"] = segment
            customers.append(customer)
            conn.execute(
                "INSERT INTO customers VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    customer_id, country, origin, ctype, industry, regional, product,
                    customer["lane"], customer["tenure_months"], segment,
                    customer["price_sensitivity"], customer["speed_priority"],
                    customer["customs_priority"], customer["enterprise_origin"],
                    customer["company_size"], customer["business_scenario"],
                    customer["customer_role"],
                ),
            )

    return customers


def choose_language(country: str) -> str:
    options = LANGUAGES[country]
    return random.choices([x[0] for x in options], weights=[x[1] for x in options], k=1)[0]


def seed_surveys(conn: sqlite3.Connection, customers: list[dict]) -> None:
    customer_pool: dict[tuple[str, str], list[dict]] = {}
    for customer in customers:
        customer_pool.setdefault(
            (customer["country_code"], customer["customer_type"]), []
        ).append(customer)

    channels = [
        "search", "social_media", "marketplace", "merchant_community",
        "sales_visit", "event", "app_or_website", "referral",
    ]
    quotas = (
        ["individual"] * 300
        + ["local_seller"] * 320
        + ["china_seller"] * 180
    )
    for country in COUNTRIES:
        for index, ctype in enumerate(quotas, start=1):
            language = choose_language(country)
            customer = random.choice(customer_pool[(country, ctype)])
            open_index = random.randrange(len(SURVEY_OPEN_TEXT[language]))
            open_text = SURVEY_OPEN_TEXT[language][open_index]
            translated_open = SURVEY_OPEN_TEXT["zh"][open_index]
            if ctype == "individual":
                monthly_shipments = random.randint(1, 18)
                monthly_spend = round(random.uniform(20, 700), 2)
                price_importance = random.uniform(4.0, 5.0)
                speed_importance = random.uniform(2.6, 4.5)
                customs_importance = random.uniform(2.0, 3.8)
                wtp = random.uniform(18, 85)
                company_size = "individual"
            elif ctype == "local_seller":
                monthly_shipments = random.randint(30, 1800)
                monthly_spend = round(random.uniform(2_500, 85_000), 2)
                price_importance = random.uniform(3.4, 4.9)
                speed_importance = random.uniform(3.8, 5.0)
                customs_importance = random.uniform(3.7, 5.0)
                wtp = random.uniform(45, 280)
                company_size = random.choice(["small", "medium", "large"])
            else:
                monthly_shipments = random.randint(120, 5000)
                monthly_spend = round(random.uniform(8_000, 150_000), 2)
                price_importance = random.uniform(3.0, 4.8)
                speed_importance = random.uniform(4.1, 5.0)
                customs_importance = random.uniform(3.6, 4.9)
                wtp = random.uniform(28, 190)
                company_size = random.choice(["small", "medium", "large"])

            security_importance = random.uniform(3.6, 5.0)
            tracking_importance = random.uniform(3.2, 5.0)
            satisfaction = lambda importance: max(
                1.0, min(5.0, importance - random.uniform(-0.55, 0.75))
            )
            satisfaction_values = [
                satisfaction(price_importance),
                satisfaction(speed_importance),
                satisfaction(security_importance),
                satisfaction(customs_importance),
                satisfaction(tracking_importance),
            ]
            nps = max(
                0,
                min(
                    10,
                    round(
                        (sum(satisfaction_values) / len(satisfaction_values) - 1)
                        * 2.6
                        + random.uniform(-1.5, 1.5)
                    ),
                ),
            )
            respondent_id = f"SUR-{country}-{index:04d}"
            evidence_id = f"EV-SURVEY-{country}-{index:04d}"
            submitted_at = date(
                2026, random.randint(1, 11), random.randint(1, 28)
            ).isoformat()
            role = (
                "consumer_sender"
                if ctype == "individual"
                else random.choice(["shipper", "purchasing_decision_maker", "local_recipient"])
            )
            scenario = (
                "local_delivery"
                if ctype == "individual"
                else random.choices(
                    ["local", "cross_border", "supply_chain"],
                    weights=[0.25, 0.58, 0.17],
                )[0]
            )
            add_evidence(
                conn, evidence_id, "SRC-DEMO-SURVEY",
                f"Survey response {respondent_id}", "survey_response",
                country, submitted_at, None, None,
                "模拟多语言客户问卷；用于演示问卷重要性、满意度与价格意愿分析。",
                open_text, f"survey_responses:{respondent_id}", "simulated", "valid", "approved",
            )
            conn.execute(
                """
                INSERT INTO survey_responses VALUES
                (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    respondent_id, customer["customer_id"], country, ctype, language,
                    submitted_at, customer["region"], role, company_size, scenario,
                    monthly_shipments, monthly_spend, round(price_importance, 2),
                    round(speed_importance, 2), round(security_importance, 2),
                    round(customs_importance, 2), round(tracking_importance, 2),
                    round(satisfaction_values[0], 2), round(satisfaction_values[1], 2),
                    round(satisfaction_values[2], 2), round(satisfaction_values[3], 2),
                    round(satisfaction_values[4], 2), round(wtp, 2), nps,
                    random.choice(channels), open_text, translated_open, "simulated",
                    evidence_id,
                ),
            )


def seed_feedback(conn: sqlite3.Connection, customers: list[dict]) -> None:
    by_country_type: dict[tuple[str, str], list[dict]] = {}
    for customer in customers:
        by_country_type.setdefault((customer["country_code"], customer["customer_type"]), []).append(customer)

    index = 0
    for country, data in COUNTRIES.items():
        for _ in range(1000):
            index += 1
            ctype = weighted_type(country)
            language = choose_language(country)
            template_pool = (
                TYPE_TOPIC_BIAS[ctype]
                if random.random() < 0.72
                else list(range(len(FEEDBACK_TEMPLATES[language])))
            )
            template_index = random.choice(template_pool)
            template = FEEDBACK_TEMPLATES[language][template_index]
            raw_text, topic1, sentiment1, need1, topic2, sentiment2, need2 = template
            raw_text = f"{raw_text} {random.choice(REVIEW_VARIATIONS[language])}"
            customer_pool = by_country_type.get((country, ctype), [])
            customer = random.choice(customer_pool) if customer_pool and random.random() > 0.18 else None

            sentiments = [sentiment1, sentiment2]
            overall = "negative" if "negative" in sentiments else ("positive" if sentiments.count("positive") >= 1 else "neutral")
            severity = "high" if sentiments.count("negative") == 2 else ("medium" if "negative" in sentiments else "low")
            if random.random() < 0.06:
                overall = "review"
                severity = "medium"

            translation = FEEDBACK_TRANSLATIONS[language][template_index]

            feedback_id = f"FB-{country}-{index:04d}"
            evidence_id = f"EV-VOC-{country}-{index:04d}"
            competitor = None
            if random.random() < 0.12:
                competitor = random.choice(["DHL Express", "J&T Express", "Ninja Van", "FedEx"])
            feedback_date = date(2026, random.randint(1, 11), random.randint(1, 28)).isoformat()
            review_status = "pending" if overall == "review" else "approved"
            star_rating = {
                "positive": random.choice([4, 5]),
                "neutral": 3,
                "negative": random.choice([1, 2, 3]),
                "review": 3,
            }[overall]
            brand = random.choices(
                ["SF International", "DHL Express", "J&T Express", "Ninja Van", "Other"],
                weights=[0.46, 0.18, 0.15, 0.13, 0.08],
            )[0]
            source_name = random.choice(["App Store review simulation", "Google Play review simulation"])
            add_evidence(
                conn, evidence_id, "SRC-DEMO-VOC", f"Customer feedback {feedback_id}",
                "voice_of_customer", country, feedback_date, None, None,
                "模拟多语言客户反馈；用于演示 ABSA 与证据下钻。",
                raw_text, f"feedbacks:{feedback_id}", "simulated",
                "partial" if overall == "review" else "valid", review_status,
            )
            conn.execute(
                """
                INSERT INTO feedbacks VALUES
                (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    feedback_id, customer["customer_id"] if customer else None, country, ctype,
                    feedback_date, language, raw_text, translation, overall, severity,
                    competitor, review_status, "prepared_rule_assisted", "simulated", evidence_id,
                    star_rating, brand, source_name,
                ),
            )
            for aspect_num, (topic, sentiment, need) in enumerate(
                [(topic1, sentiment1, need1), (topic2, sentiment2, need2)], start=1
            ):
                conn.execute(
                    """
                    INSERT INTO feedback_aspects
                    (feedback_id, topic, service_stage, sentiment, need_label, evidence_span)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (
                        feedback_id, topic, service_stage(topic), sentiment, need,
                        raw_text if aspect_num == 1 else raw_text,
                    ),
                )


def reconcile_operations_metrics(conn: sqlite3.Connection) -> None:
    """Align market KPI evidence with the generated customer-level aggregates."""
    for country in COUNTRIES:
        ops = conn.execute(
            """
            SELECT SUM(cm.revenue_usd) / 1000000.0 AS revenue_m,
                   SUM(cm.orders) / 1000.0 AS orders_k,
                   AVG(cm.satisfaction) AS satisfaction,
                   COUNT(DISTINCT cm.customer_id) AS customers
            FROM customer_monthly cm
            JOIN customers c ON c.customer_id = cm.customer_id
            WHERE c.country_code = ?
            """,
            (country,),
        ).fetchone()
        updates = {
            "sf_revenue_m_usd": round(ops["revenue_m"], 2),
            "sf_orders_k": round(ops["orders_k"], 1),
            "satisfaction": round(ops["satisfaction"], 2),
            "customers": ops["customers"],
        }
        for metric_key, value in updates.items():
            conn.execute(
                """
                UPDATE market_metrics SET value = ?
                WHERE country_code = ? AND metric_key = ?
                """,
                (value, country, metric_key),
            )
            metric = conn.execute(
                """
                SELECT metric_en, unit, evidence_id FROM market_metrics
                WHERE country_code = ? AND metric_key = ?
                """,
                (country, metric_key),
            ).fetchone()
            conn.execute(
                """
                UPDATE evidence_items
                SET value_text = ?,
                    excerpt = ?
                WHERE evidence_id = ?
                """,
                (
                    str(value),
                    f"{metric['metric_en']} for {country}: {value} {metric['unit']}",
                    metric["evidence_id"],
                ),
            )


def service_stage(topic: str) -> str:
    return {
        "price": "报价与结算",
        "delivery": "运输与派送",
        "clearance": "清关",
        "tracking": "物流追踪",
        "customer_service": "客户服务",
        "pickup": "揽收",
        "security": "运输安全",
        "documentation": "单证",
        "returns": "退件",
    }.get(topic, "其他")


def main() -> None:
    random.seed(SEED)
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(DB_PATH) as conn:
        conn.row_factory = sqlite3.Row
        create_schema(conn)
        seed_market(conn)
        customers = seed_customers(conn)
        reconcile_operations_metrics(conn)
        seed_surveys(conn, customers)
        seed_feedback(conn, customers)
        conn.commit()

    with sqlite3.connect(DB_PATH) as conn:
        report = {
            "database": str(DB_PATH.relative_to(ROOT)),
            "data_version": DATA_VERSION,
            "as_of": AS_OF,
            "sources": conn.execute("SELECT COUNT(*) FROM source_registry").fetchone()[0],
            "evidence": conn.execute("SELECT COUNT(*) FROM evidence_items").fetchone()[0],
            "customers": conn.execute("SELECT COUNT(*) FROM customers").fetchone()[0],
            "customer_monthly": conn.execute("SELECT COUNT(*) FROM customer_monthly").fetchone()[0],
            "feedback": conn.execute("SELECT COUNT(*) FROM feedbacks").fetchone()[0],
            "surveys": conn.execute("SELECT COUNT(*) FROM survey_responses").fetchone()[0],
            "feedback_aspects": conn.execute("SELECT COUNT(*) FROM feedback_aspects").fetchone()[0],
            "competitors": conn.execute("SELECT COUNT(*) FROM competitors").fetchone()[0],
        }
    checksum = hashlib.sha256(DB_PATH.read_bytes()).hexdigest()[:16]
    report["checksum"] = checksum
    (ROOT / "backend" / "data" / "seed_report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    shutil.copy2(DB_PATH, DB_PATH.with_name("sf_global_insight_backup.db"))
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
