type NameLocale = "zh-CN" | "en-US" | "ko-KR";

type LocalizedText = {
  en: string;
  ko: string;
};

const DRUG_BASE_NAMES: Record<string, LocalizedText> = {
  对乙酰氨基酚: { en: "Acetaminophen", ko: "아세트아미노펜" },
  布洛芬: { en: "Ibuprofen", ko: "이부프로펜" },
  阿司匹林: { en: "Aspirin", ko: "아스피린" },
  华法林: { en: "Warfarin", ko: "와파린" },
  华法林钠: { en: "Warfarin Sodium", ko: "와파린나트륨" },
  苯磺酸氨氯地平: { en: "Amlodipine Besylate", ko: "암로디핀베실산염" },
  氨氯地平: { en: "Amlodipine", ko: "암로디핀" },
  缬沙坦: { en: "Valsartan", ko: "발사르탄" },
  盐酸二甲双胍: { en: "Metformin Hydrochloride", ko: "메트포르민염산염" },
  二甲双胍: { en: "Metformin", ko: "메트포르민" },
  阿托伐他汀钙: { en: "Atorvastatin Calcium", ko: "아토르바스타틴칼슘" },
  阿托伐他汀: { en: "Atorvastatin", ko: "아토르바스타틴" },
  奥美拉唑: { en: "Omeprazole", ko: "오메프라졸" },
  硫酸氢氯吡格雷: { en: "Clopidogrel Bisulfate", ko: "클로피도그렐황산수소염" },
  氯吡格雷: { en: "Clopidogrel", ko: "클로피도그렐" },
  氯雷他定: { en: "Loratadine", ko: "로라타딘" },
  盐酸西替利嗪: { en: "Cetirizine Hydrochloride", ko: "세티리진염산염" },
  西替利嗪: { en: "Cetirizine", ko: "세티리진" },
  蒙脱石: { en: "Montmorillonite", ko: "몬모릴로나이트" },
  硝酸甘油: { en: "Nitroglycerin", ko: "니트로글리세린" },
  阿莫西林: { en: "Amoxicillin", ko: "아목시실린" },
  对乙酰氨基酚等多种成分: {
    en: "Acetaminophen and other ingredients",
    ko: "아세트아미노펜 등 복합 성분"
  },
  复方感冒药: {
    en: "Combination Cold Medicine",
    ko: "복합감기약"
  },
  硝苯地平: { en: "Nifedipine", ko: "니페디핀" },
  氯沙坦钾: { en: "Losartan Potassium", ko: "로사르탄칼륨" },
  氯沙坦: { en: "Losartan", ko: "로사르탄" },
  琥珀酸美托洛尔: { en: "Metoprolol Succinate", ko: "메토프롤롤숙신산염" },
  酒石酸美托洛尔: { en: "Metoprolol Tartrate", ko: "메토프롤롤주석산염" },
  美托洛尔: { en: "Metoprolol", ko: "메토프롤롤" },
  格列齐特: { en: "Gliclazide", ko: "글리클라지드" },
  头孢克肟: { en: "Cefixime", ko: "세픽심" },
  头孢呋辛酯: { en: "Cefuroxime Axetil", ko: "세푸록심악세틸" },
  头孢地尼: { en: "Cefdinir", ko: "세프디니르" },
  头孢氨苄: { en: "Cefalexin", ko: "세팔렉신" },
  头孢克洛: { en: "Cefaclor", ko: "세파클러" },
  盐酸氨溴索: { en: "Ambroxol Hydrochloride", ko: "암브록솔염산염" },
  氨溴索: { en: "Ambroxol", ko: "암브록솔" },
  乙酰半胱氨酸: { en: "Acetylcysteine", ko: "아세틸시스테인" },
  氢溴酸右美沙芬: { en: "Dextromethorphan Hydrobromide", ko: "덱스트로메토르판브롬화수소산염" },
  右美沙芬: { en: "Dextromethorphan", ko: "덱스트로메토르판" },
  甘草等复方成分: { en: "Licorice and other ingredients", ko: "감초 등 복합 성분" },
  复方甘草: { en: "Compound Licorice", ko: "복합감초" },
  甘草: { en: "Licorice", ko: "감초" },
  桉柠蒎: { en: "Eucalyptol, Limonene and Pinene", ko: "유칼립톨·리모넨·피넨" },
  桉油精等复方成分: { en: "Eucalyptol and other ingredients", ko: "유칼립톨 등 복합 성분" },
  孟鲁司特钠: { en: "Montelukast Sodium", ko: "몬테루카스트나트륨" },
  孟鲁司特: { en: "Montelukast", ko: "몬테루카스트" },
  硫酸沙丁胺醇: { en: "Salbutamol Sulfate", ko: "살부타몰황산염" },
  沙丁胺醇: { en: "Salbutamol", ko: "살부타몰" },
  布地奈德: { en: "Budesonide", ko: "부데소니드" },
  布地奈德福莫特罗: { en: "Budesonide and Formoterol", ko: "부데소니드·포모테롤" },
  布地奈德与福莫特罗: { en: "Budesonide and Formoterol", ko: "부데소니드·포모테롤" },
  氨茶碱: { en: "Aminophylline", ko: "아미노필린" },
  左氧氟沙星: { en: "Levofloxacin", ko: "레보플록사신" },
  莫西沙星: { en: "Moxifloxacin", ko: "목시플록사신" },
  阿奇霉素: { en: "Azithromycin", ko: "아지트로마이신" },
  克拉霉素: { en: "Clarithromycin", ko: "클래리트로마이신" },
  甲硝唑: { en: "Metronidazole", ko: "메트로니다졸" },
  奥硝唑: { en: "Ornidazole", ko: "오르니다졸" },
  氟康唑: { en: "Fluconazole", ko: "플루코나졸" },
  阿昔洛韦: { en: "Aciclovir", ko: "아시클로버" },
  磷酸奥司他韦: { en: "Oseltamivir Phosphate", ko: "오셀타미비르인산염" },
  奥司他韦: { en: "Oseltamivir", ko: "오셀타미비르" },
  利巴韦林: { en: "Ribavirin", ko: "리바비린" },
  地氯雷他定: { en: "Desloratadine", ko: "데슬로라타딘" },
  依巴斯汀: { en: "Ebastine", ko: "에바스틴" },
  马来酸氯苯那敏: { en: "Chlorphenamine Maleate", ko: "클로르페니라민말레산염" },
  氯苯那敏: { en: "Chlorphenamine", ko: "클로르페니라민" },
  糠酸莫米松: { en: "Mometasone Furoate", ko: "모메타손푸로에이트" },
  莫米松: { en: "Mometasone", ko: "모메타손" },
  醋酸泼尼松: { en: "Prednisone Acetate", ko: "프레드니손초산염" },
  泼尼松: { en: "Prednisone", ko: "프레드니손" },
  地塞米松: { en: "Dexamethasone", ko: "덱사메타손" },
  双氯芬酸钠: { en: "Diclofenac Sodium", ko: "디클로페낙나트륨" },
  双氯芬酸: { en: "Diclofenac", ko: "디클로페낙" },
  塞来昔布: { en: "Celecoxib", ko: "셀레콕시브" },
  洛索洛芬钠: { en: "Loxoprofen Sodium", ko: "록소프로펜나트륨" },
  洛索洛芬: { en: "Loxoprofen", ko: "록소프로펜" },
  盐酸曲马多: { en: "Tramadol Hydrochloride", ko: "트라마돌염산염" },
  曲马多: { en: "Tramadol", ko: "트라마돌" },
  加巴喷丁: { en: "Gabapentin", ko: "가바펜틴" },
  普瑞巴林: { en: "Pregabalin", ko: "프레가발린" },
  甲钴胺: { en: "Mecobalamin", ko: "메코발라민" },
  维生素B1: { en: "Vitamin B1", ko: "비타민 B1" },
  维生素B12: { en: "Vitamin B12", ko: "비타민 B12" },
  叶酸: { en: "Folic Acid", ko: "엽산" },
  碳酸钙D3: { en: "Calcium Carbonate and Vitamin D3", ko: "탄산칼슘·비타민D3" },
  碳酸钙与维生素D3: { en: "Calcium Carbonate and Vitamin D3", ko: "탄산칼슘·비타민D3" },
  阿仑膦酸钠: { en: "Alendronate Sodium", ko: "알렌드로네이트나트륨" },
  骨化三醇: { en: "Calcitriol", ko: "칼시트리올" },
  左甲状腺素钠: { en: "Levothyroxine Sodium", ko: "레보티록신나트륨" },
  左甲状腺素: { en: "Levothyroxine", ko: "레보티록신" },
  甲巯咪唑: { en: "Methimazole", ko: "메티마졸" },
  别嘌醇: { en: "Allopurinol", ko: "알로푸리놀" },
  非布司他: { en: "Febuxostat", ko: "페북소스타트" },
  秋水仙碱: { en: "Colchicine", ko: "콜히친" },
  呋塞米: { en: "Furosemide", ko: "푸로세미드" },
  氢氯噻嗪: { en: "Hydrochlorothiazide", ko: "히드로클로로티아지드" },
  螺内酯: { en: "Spironolactone", ko: "스피로놀락톤" },
  缬沙坦氨氯地平: { en: "Valsartan and Amlodipine", ko: "발사르탄·암로디핀" },
  缬沙坦与氨氯地平: { en: "Valsartan and Amlodipine", ko: "발사르탄·암로디핀" },
  厄贝沙坦: { en: "Irbesartan", ko: "이르베사르탄" },
  替米沙坦: { en: "Telmisartan", ko: "텔미사르탄" },
  培哚普利叔丁胺: { en: "Perindopril Erbumine", ko: "페린도프릴에르부민" },
  培哚普利: { en: "Perindopril", ko: "페린도프릴" },
  马来酸依那普利: { en: "Enalapril Maleate", ko: "에날라프릴말레산염" },
  依那普利: { en: "Enalapril", ko: "에날라프릴" },
  富马酸比索洛尔: { en: "Bisoprolol Fumarate", ko: "비소프롤롤푸마르산염" },
  比索洛尔: { en: "Bisoprolol", ko: "비소프롤롤" },
  盐酸地尔硫卓: { en: "Diltiazem Hydrochloride", ko: "딜티아젬염산염" },
  地尔硫卓: { en: "Diltiazem", ko: "딜티아젬" },
  单硝酸异山梨酯: { en: "Isosorbide Mononitrate", ko: "이소소르비드모노나이트레이트" },
  川芎冰片等复方成分: { en: "Chuanxiong and Borneol combination", ko: "천궁·빙편 복합 성분" },
  速效救心: { en: "Suxiao Jiuxin", ko: "속효구심" },
  利伐沙班: { en: "Rivaroxaban", ko: "리바록사반" },
  达比加群酯: { en: "Dabigatran Etexilate", ko: "다비가트란에텍실레이트" },
  瑞舒伐他汀钙: { en: "Rosuvastatin Calcium", ko: "로수바스타틴칼슘" },
  瑞舒伐他汀: { en: "Rosuvastatin", ko: "로수바스타틴" },
  非诺贝特: { en: "Fenofibrate", ko: "페노피브레이트" },
  依折麦布: { en: "Ezetimibe", ko: "에제티미브" },
  西格列汀: { en: "Sitagliptin", ko: "시타글립틴" },
  利格列汀: { en: "Linagliptin", ko: "리나글립틴" },
  达格列净: { en: "Dapagliflozin", ko: "다파글리플로진" },
  恩格列净: { en: "Empagliflozin", ko: "엠파글리플로진" },
  阿卡波糖: { en: "Acarbose", ko: "아카보스" },
  格列美脲: { en: "Glimepiride", ko: "글리메피리드" },
  甘精胰岛素: { en: "Insulin Glargine", ko: "인슐린글라진" },
  门冬胰岛素: { en: "Insulin Aspart", ko: "인슐린아스파르트" },
  雷贝拉唑钠: { en: "Rabeprazole Sodium", ko: "라베프라졸나트륨" },
  雷贝拉唑: { en: "Rabeprazole", ko: "라베프라졸" },
  泮托拉唑钠: { en: "Pantoprazole Sodium", ko: "판토프라졸나트륨" },
  泮托拉唑: { en: "Pantoprazole", ko: "판토프라졸" },
  法莫替丁: { en: "Famotidine", ko: "파모티딘" },
  铝碳酸镁: { en: "Hydrotalcite", ko: "히드로탈사이트" },
  多潘立酮: { en: "Domperidone", ko: "돔페리돈" },
  枸橼酸莫沙必利: { en: "Mosapride Citrate", ko: "모사프리드구연산염" },
  莫沙必利: { en: "Mosapride", ko: "모사프리드" },
  乳果糖: { en: "Lactulose", ko: "락툴로오스" },
  聚乙二醇4000: { en: "Macrogol 4000", ko: "마크로골 4000" },
  益生菌复方: { en: "Probiotic Combination", ko: "프로바이오틱 복합제" },
  双歧杆菌三联活菌: {
    en: "Triple Bifidobacterium Live Bacteria",
    ko: "비피도박테리움 3종 생균"
  },
  盐酸坦索罗辛: { en: "Tamsulosin Hydrochloride", ko: "탐스로신염산염" },
  坦索罗辛: { en: "Tamsulosin", ko: "탐스로신" },
  非那雄胺: { en: "Finasteride", ko: "피나스테리드" },
  琥珀酸索利那新: { en: "Solifenacin Succinate", ko: "솔리페나신숙신산염" },
  索利那新: { en: "Solifenacin", ko: "솔리페나신" },
  盐酸洛哌丁胺: { en: "Loperamide Hydrochloride", ko: "로페라미드염산염" },
  洛哌丁胺: { en: "Loperamide", ko: "로페라미드" },
  枯草杆菌二联活菌: {
    en: "Bacillus Subtilis Dual Live Bacteria",
    ko: "바실루스서브틸리스 2종 생균"
  },
  妥布霉素: { en: "Tobramycin", ko: "토브라마이신" },
  玻璃酸钠: { en: "Sodium Hyaluronate", ko: "히알루론산나트륨" },
  莫匹罗星: { en: "Mupirocin", ko: "무피로신" },
  酮康唑: { en: "Ketoconazole", ko: "케토코나졸" },
  炉甘石: { en: "Calamine", ko: "칼라민" },
  炉甘石与氧化锌: { en: "Calamine and Zinc Oxide", ko: "칼라민·산화아연" },
  复方氨酚烷胺: {
    en: "Compound Paracetamol and Amantadine Hydrochloride",
    ko: "복합아세트아미노펜·아만타딘염산염"
  },
  对乙酰氨基酚等复方成分: {
    en: "Acetaminophen and other ingredients",
    ko: "아세트아미노펜 등 복합 성분"
  },
  尼莫地平: { en: "Nimodipine", ko: "니모디핀" },
  盐酸倍他司汀: { en: "Betahistine Hydrochloride", ko: "베타히스틴염산염" },
  倍他司汀: { en: "Betahistine", ko: "베타히스틴" },
  盐酸氟桂利嗪: { en: "Flunarizine Hydrochloride", ko: "플루나리진염산염" },
  氟桂利嗪: { en: "Flunarizine", ko: "플루나리진" },
  银杏叶提取物: { en: "Ginkgo Biloba Extract", ko: "은행잎 추출물" },
  多巴丝肼: { en: "Levodopa and Benserazide", ko: "레보도파·벤세라지드" },
  左旋多巴与苄丝肼: { en: "Levodopa and Benserazide", ko: "레보도파·벤세라지드" },
  盐酸苯海索: { en: "Trihexyphenidyl Hydrochloride", ko: "트리헥시페니딜염산염" },
  苯海索: { en: "Trihexyphenidyl", ko: "트리헥시페니딜" },
  氯硝西泮: { en: "Clonazepam", ko: "클로나제팜" },
  佐匹克隆: { en: "Zopiclone", ko: "조피클론" },
  洛伐他汀: { en: "Lovastatin", ko: "로바스타틴" },
  普伐他汀钠: { en: "Pravastatin Sodium", ko: "프라바스타틴나트륨" },
  普伐他汀: { en: "Pravastatin", ko: "프라바스타틴" },
  盐酸维拉帕米: { en: "Verapamil Hydrochloride", ko: "베라파밀염산염" },
  维拉帕米: { en: "Verapamil", ko: "베라파밀" },
  盐酸胺碘酮: { en: "Amiodarone Hydrochloride", ko: "아미오다론염산염" },
  胺碘酮: { en: "Amiodarone", ko: "아미오다론" },
  碳酸氢钠: { en: "Sodium Bicarbonate", ko: "탄산수소나트륨" },
  口服补液盐: { en: "Oral Rehydration Salts", ko: "경구 수분보충염" },
  右旋糖酐铁: { en: "Iron Dextran", ko: "덱스트란철" },
  琥珀酸亚铁: { en: "Ferrous Succinate", ko: "숙신산제일철" },
  维生素D: { en: "Vitamin D", ko: "비타민 D" },
  复合维生素B: { en: "Compound Vitamin B", ko: "복합비타민B" },
  维生素C: { en: "Vitamin C", ko: "비타민 C" },
  维生素E: { en: "Vitamin E", ko: "비타민 E" },
  葡萄糖酸钙: { en: "Calcium Gluconate", ko: "글루콘산칼슘" },
  氯化钾: { en: "Potassium Chloride", ko: "염화칼륨" },
  噻托溴铵: { en: "Tiotropium Bromide", ko: "티오트로피움브로마이드" },
  鱼油: { en: "Fish Oil", ko: "어유" }
};

const DRUG_FORM_NAMES: Array<[string, LocalizedText]> = [
  ["肠溶软胶囊", { en: "Enteric Soft Capsules", ko: "장용연질캡슐" }],
  ["吸入混悬液", { en: "Inhalation Suspension", ko: "흡입현탁액" }],
  ["吸入粉雾剂", { en: "Inhalation Powder", ko: "흡입분말제" }],
  ["吸入气雾剂", { en: "Inhalation Aerosol", ko: "흡입에어로졸" }],
  ["鼻喷雾剂", { en: "Nasal Spray", ko: "비강스프레이" }],
  ["口服溶液", { en: "Oral Solution", ko: "경구용액" }],
  ["缓释胶囊", { en: "Sustained-Release Capsules", ko: "서방캡슐" }],
  ["肠溶胶囊", { en: "Enteric-Coated Capsules", ko: "장용캡슐" }],
  ["肠溶片", { en: "Enteric-Coated Tablets", ko: "장용정" }],
  ["缓释片", { en: "Sustained-Release Tablets", ko: "서방정" }],
  ["控释片", { en: "Controlled-Release Tablets", ko: "조절방출정" }],
  ["咀嚼片", { en: "Chewable Tablets", ko: "저작정" }],
  ["软胶囊", { en: "Soft Capsules", ko: "연질캡슐" }],
  ["注射液", { en: "Injection", ko: "주사액" }],
  ["滴眼液", { en: "Eye Drops", ko: "점안액" }],
  ["混悬液", { en: "Suspension", ko: "현탁액" }],
  ["颗粒剂", { en: "Granules", ko: "과립제" }],
  ["颗粒", { en: "Granules", ko: "과립" }],
  ["胶囊", { en: "Capsules", ko: "캡슐" }],
  ["滴剂", { en: "Drops", ko: "점적제" }],
  ["糖浆", { en: "Syrup", ko: "시럽" }],
  ["软膏", { en: "Ointment", ko: "연고" }],
  ["乳膏", { en: "Cream", ko: "크림" }],
  ["洗剂", { en: "Lotion", ko: "로션제" }],
  ["片", { en: "Tablets", ko: "정" }],
  ["散", { en: "Powder", ko: "산제" }],
  ["栓", { en: "Suppositories", ko: "좌제" }],
  ["丸", { en: "Pills", ko: "환" }]
];

const FULL_DRUG_OVERRIDES: Record<string, LocalizedText> = {
  "复方感冒药（含对乙酰氨基酚）": {
    en: "Combination Cold Medicine (containing Acetaminophen)",
    ko: "복합감기약(아세트아미노펜 함유)"
  },
  华法林钠片复方核对项: {
    en: "Warfarin Sodium Tablets (Combination Check Item)",
    ko: "와파린나트륨정(병용 대조 항목)"
  },
  口服补液盐III: {
    en: "Oral Rehydration Salts III",
    ko: "경구 수분보충염 III"
  },
  "川芎、冰片等复方成分": {
    en: "Chuanxiong and Borneol combination",
    ko: "천궁·빙편 복합 성분"
  }
};

const HERB_NAMES: Record<string, LocalizedText> = {
  枸杞子: { en: "Goji Berry (Wolfberry)", ko: "구기자" },
  枸杞: { en: "Goji Berry (Wolfberry)", ko: "구기자" },
  菊花: { en: "Chrysanthemum", ko: "국화" },
  黄芪: { en: "Astragalus Root", ko: "황기" },
  当归: { en: "Angelica Root", ko: "당귀" },
  人参: { en: "Ginseng", ko: "인삼" },
  陈皮: { en: "Tangerine Peel", ko: "진피" },
  金银花: { en: "Honeysuckle", ko: "금은화" },
  茯苓: { en: "Poria", ko: "복령" },
  山药: { en: "Chinese Yam", ko: "산약" },
  三七: { en: "Notoginseng", ko: "삼칠" },
  丹参: { en: "Salvia Root", ko: "단삼" },
  甘草: { en: "Licorice Root", ko: "감초" },
  葛根: { en: "Kudzu Root", ko: "갈근" },
  菟丝子: { en: "Dodder Seed", ko: "토사자" },
  蒲公英: { en: "Dandelion", ko: "포공영" },
  薄荷: { en: "Mint", ko: "박하" },
  山楂: { en: "Hawthorn", ko: "산사" },
  大枣: { en: "Jujube", ko: "대조" },
  决明子: { en: "Cassia Seed", ko: "결명자" },
  麦冬: { en: "Ophiopogon Root", ko: "맥문동" },
  百合: { en: "Lily Bulb", ko: "백합" },
  荷叶: { en: "Lotus Leaf", ko: "하엽" },
  生姜: { en: "Ginger", ko: "생강" },
  佛手: { en: "Finger Citron", ko: "불수" }
};

const SURNAMES: Record<string, LocalizedText> = {
  李: { en: "Li", ko: "리" },
  王: { en: "Wang", ko: "왕" },
  张: { en: "Zhang", ko: "장" },
  刘: { en: "Liu", ko: "류" },
  陈: { en: "Chen", ko: "천" },
  杨: { en: "Yang", ko: "양" },
  黄: { en: "Huang", ko: "황" },
  赵: { en: "Zhao", ko: "조" },
  吴: { en: "Wu", ko: "오" },
  周: { en: "Zhou", ko: "저우" },
  徐: { en: "Xu", ko: "쉬" },
  孙: { en: "Sun", ko: "쑨" },
  马: { en: "Ma", ko: "마" },
  朱: { en: "Zhu", ko: "주" },
  胡: { en: "Hu", ko: "후" },
  郭: { en: "Guo", ko: "궈" },
  何: { en: "He", ko: "허" },
  高: { en: "Gao", ko: "가오" },
  林: { en: "Lin", ko: "린" },
  罗: { en: "Luo", ko: "뤄" },
  郑: { en: "Zheng", ko: "정" },
  梁: { en: "Liang", ko: "량" },
  谢: { en: "Xie", ko: "셰" },
  宋: { en: "Song", ko: "쑹" },
  唐: { en: "Tang", ko: "탕" },
  许: { en: "Xu", ko: "쉬" },
  韩: { en: "Han", ko: "한" },
  冯: { en: "Feng", ko: "펑" },
  邓: { en: "Deng", ko: "덩" },
  曹: { en: "Cao", ko: "차오" },
  彭: { en: "Peng", ko: "펑" },
  曾: { en: "Zeng", ko: "쩡" },
  肖: { en: "Xiao", ko: "샤오" },
  田: { en: "Tian", ko: "톈" },
  董: { en: "Dong", ko: "둥" },
  袁: { en: "Yuan", ko: "위안" },
  潘: { en: "Pan", ko: "판" },
  于: { en: "Yu", ko: "위" },
  蒋: { en: "Jiang", ko: "장" },
  蔡: { en: "Cai", ko: "차이" },
  余: { en: "Yu", ko: "위" },
  杜: { en: "Du", ko: "두" },
  叶: { en: "Ye", ko: "예" },
  程: { en: "Cheng", ko: "청" },
  苏: { en: "Su", ko: "쑤" },
  魏: { en: "Wei", ko: "웨이" },
  吕: { en: "Lyu", ko: "뤼" },
  丁: { en: "Ding", ko: "딩" },
  任: { en: "Ren", ko: "런" },
  沈: { en: "Shen", ko: "선" },
  姚: { en: "Yao", ko: "야오" },
  卢: { en: "Lu", ko: "루" },
  姜: { en: "Jiang", ko: "장" },
  崔: { en: "Cui", ko: "추이" },
  钟: { en: "Zhong", ko: "중" },
  谭: { en: "Tan", ko: "탄" },
  陆: { en: "Lu", ko: "루" },
  汪: { en: "Wang", ko: "왕" },
  范: { en: "Fan", ko: "판" },
  金: { en: "Jin", ko: "진" },
  石: { en: "Shi", ko: "스" },
  廖: { en: "Liao", ko: "랴오" },
  贾: { en: "Jia", ko: "자" },
  夏: { en: "Xia", ko: "샤" },
  韦: { en: "Wei", ko: "웨이" },
  傅: { en: "Fu", ko: "푸" },
  方: { en: "Fang", ko: "팡" },
  白: { en: "Bai", ko: "바이" },
  邹: { en: "Zou", ko: "쩌우" },
  孟: { en: "Meng", ko: "멍" },
  熊: { en: "Xiong", ko: "슝" },
  秦: { en: "Qin", ko: "친" },
  邱: { en: "Qiu", ko: "치우" },
  江: { en: "Jiang", ko: "장" },
  尹: { en: "Yin", ko: "인" },
  薛: { en: "Xue", ko: "쉐" },
  闫: { en: "Yan", ko: "옌" },
  段: { en: "Duan", ko: "돤" },
  雷: { en: "Lei", ko: "레이" },
  侯: { en: "Hou", ko: "허우" },
  龙: { en: "Long", ko: "룽" },
  史: { en: "Shi", ko: "스" },
  陶: { en: "Tao", ko: "타오" },
  黎: { en: "Li", ko: "리" },
  贺: { en: "He", ko: "허" },
  顾: { en: "Gu", ko: "구" },
  毛: { en: "Mao", ko: "마오" },
  郝: { en: "Hao", ko: "하오" },
  龚: { en: "Gong", ko: "궁" },
  邵: { en: "Shao", ko: "샤오" },
  万: { en: "Wan", ko: "완" },
  钱: { en: "Qian", ko: "치엔" },
  严: { en: "Yan", ko: "옌" },
  覃: { en: "Qin", ko: "친" },
  武: { en: "Wu", ko: "우" },
  戴: { en: "Dai", ko: "다이" },
  莫: { en: "Mo", ko: "모" },
  孔: { en: "Kong", ko: "쿵" },
  向: { en: "Xiang", ko: "샹" },
  汤: { en: "Tang", ko: "탕" }
};

const COMPOUND_SURNAMES: Record<string, LocalizedText> = {
  欧阳: { en: "Ouyang", ko: "어우양" },
  司马: { en: "Sima", ko: "쓰마" },
  上官: { en: "Shangguan", ko: "상관" },
  诸葛: { en: "Zhuge", ko: "주거" },
  东方: { en: "Dongfang", ko: "둥팡" },
  皇甫: { en: "Huangfu", ko: "황푸" },
  尉迟: { en: "Yuchi", ko: "위츠" },
  公孙: { en: "Gongsun", ko: "궁쑨" },
  慕容: { en: "Murong", ko: "무룽" },
  令狐: { en: "Linghu", ko: "링후" },
  宇文: { en: "Yuwen", ko: "위원" },
  长孙: { en: "Zhangsun", ko: "장쑨" },
  司徒: { en: "Situ", ko: "쓰투" },
  司空: { en: "Sikong", ko: "쓰쿵" },
  夏侯: { en: "Xiahou", ko: "샤허우" }
};

const HONORIFICS: Record<string, { enPrefix: string; koSuffix: string }> = {
  阿姨: { enPrefix: "Auntie", koSuffix: "아주머니" },
  大妈: { enPrefix: "Auntie", koSuffix: "아주머니" },
  婶婶: { enPrefix: "Auntie", koSuffix: "숙모" },
  奶奶: { enPrefix: "Grandma", koSuffix: "할머니" },
  姥姥: { enPrefix: "Grandma", koSuffix: "외할머니" },
  大爷: { enPrefix: "Grandpa", koSuffix: "할아버지" },
  爷爷: { enPrefix: "Grandpa", koSuffix: "할아버지" },
  叔叔: { enPrefix: "Uncle", koSuffix: "삼촌" },
  伯伯: { enPrefix: "Uncle", koSuffix: "큰아버지" },
  大姐: { enPrefix: "Ms.", koSuffix: "여사님" },
  小姐: { enPrefix: "Ms.", koSuffix: "씨" },
  女士: { enPrefix: "Ms.", koSuffix: "여사님" },
  先生: { enPrefix: "Mr.", koSuffix: "선생님" },
  老师: { enPrefix: "Teacher", koSuffix: "선생님" },
  医生: { enPrefix: "Dr.", koSuffix: "의사 선생님" },
  药师: { enPrefix: "Pharmacist", koSuffix: "약사" },
  师傅: { enPrefix: "Mr.", koSuffix: "기사님" }
};

const GIVEN_NAME_CHARS: Record<string, LocalizedText> = {
  晓: { en: "Xiao", ko: "샤오" },
  明: { en: "Ming", ko: "밍" },
  华: { en: "Hua", ko: "화" },
  强: { en: "Qiang", ko: "치앙" },
  伟: { en: "Wei", ko: "웨이" },
  芳: { en: "Fang", ko: "팡" },
  娜: { en: "Na", ko: "나" },
  敏: { en: "Min", ko: "민" },
  静: { en: "Jing", ko: "징" },
  丽: { en: "Li", ko: "리" },
  军: { en: "Jun", ko: "쥔" },
  磊: { en: "Lei", ko: "레이" },
  洋: { en: "Yang", ko: "양" },
  勇: { en: "Yong", ko: "융" },
  艳: { en: "Yan", ko: "옌" },
  杰: { en: "Jie", ko: "제" },
  娟: { en: "Juan", ko: "쥐안" },
  涛: { en: "Tao", ko: "타오" },
  超: { en: "Chao", ko: "차오" },
  秀: { en: "Xiu", ko: "슈" },
  英: { en: "Ying", ko: "잉" },
  玉: { en: "Yu", ko: "위" },
  兰: { en: "Lan", ko: "란" },
  梅: { en: "Mei", ko: "메이" },
  花: { en: "Hua", ko: "화" },
  平: { en: "Ping", ko: "핑" },
  刚: { en: "Gang", ko: "강" },
  桂: { en: "Gui", ko: "구이" },
  凤: { en: "Feng", ko: "펑" },
  珍: { en: "Zhen", ko: "전" },
  琴: { en: "Qin", ko: "친" },
  红: { en: "Hong", ko: "훙" },
  玲: { en: "Ling", ko: "링" },
  燕: { en: "Yan", ko: "옌" },
  健: { en: "Jian", ko: "젠" },
  国: { en: "Guo", ko: "궈" },
  建: { en: "Jian", ko: "젠" },
  文: { en: "Wen", ko: "원" },
  斌: { en: "Bin", ko: "빈" },
  宁: { en: "Ning", ko: "닝" },
  欣: { en: "Xin", ko: "신" },
  悦: { en: "Yue", ko: "웨" },
  佳: { en: "Jia", ko: "자" },
  慧: { en: "Hui", ko: "후이" },
  婷: { en: "Ting", ko: "팅" },
  雪: { en: "Xue", ko: "쉐" },
  颖: { en: "Ying", ko: "잉" },
  琳: { en: "Lin", ko: "린" },
  宇: { en: "Yu", ko: "위" },
  轩: { en: "Xuan", ko: "쉬안" },
  浩: { en: "Hao", ko: "하오" },
  然: { en: "Ran", ko: "란" },
  博: { en: "Bo", ko: "보" },
  晨: { en: "Chen", ko: "천" },
  阳: { en: "Yang", ko: "양" },
  峰: { en: "Feng", ko: "펑" },
  安: { en: "An", ko: "안" },
  康: { en: "Kang", ko: "캉" },
  乐: { en: "Le", ko: "러" },
  福: { en: "Fu", ko: "푸" },
  禄: { en: "Lu", ko: "루" },
  寿: { en: "Shou", ko: "서우" },
  喜: { en: "Xi", ko: "시" },
  春: { en: "Chun", ko: "춘" },
  秋: { en: "Qiu", ko: "치우" },
  冬: { en: "Dong", ko: "둥" },
  夏: { en: "Xia", ko: "샤" },
  雨: { en: "Yu", ko: "위" },
  晴: { en: "Qing", ko: "칭" },
  云: { en: "Yun", ko: "윈" },
  舒: { en: "Shu", ko: "수" },
  雅: { en: "Ya", ko: "야" },
  琪: { en: "Qi", ko: "치" },
  瑞: { en: "Rui", ko: "루이" },
  泽: { en: "Ze", ko: "저" },
  凯: { en: "Kai", ko: "카이" },
  俊: { en: "Jun", ko: "쥔" },
  嘉: { en: "Jia", ko: "자" },
  怡: { en: "Yi", ko: "이" },
  彤: { en: "Tong", ko: "퉁" },
  菲: { en: "Fei", ko: "페이" },
  诗: { en: "Shi", ko: "스" },
  涵: { en: "Han", ko: "한" },
  梓: { en: "Zi", ko: "쯔" },
  睿: { en: "Rui", ko: "루이" },
  铭: { en: "Ming", ko: "밍" },
  航: { en: "Hang", ko: "항" },
  飞: { en: "Fei", ko: "페이" },
  鹏: { en: "Peng", ko: "펑" },
  辉: { en: "Hui", ko: "후이" },
  东: { en: "Dong", ko: "둥" },
  南: { en: "Nan", ko: "난" },
  西: { en: "Xi", ko: "시" },
  北: { en: "Bei", ko: "베이" },
  中: { en: "Zhong", ko: "중" },
  正: { en: "Zheng", ko: "정" },
  德: { en: "De", ko: "더" },
  仁: { en: "Ren", ko: "런" },
  义: { en: "Yi", ko: "이" },
  礼: { en: "Li", ko: "리" },
  智: { en: "Zhi", ko: "즈" },
  信: { en: "Xin", ko: "신" },
  忠: { en: "Zhong", ko: "중" },
  孝: { en: "Xiao", ko: "샤오" },
  爱: { en: "Ai", ko: "아이" },
  心: { en: "Xin", ko: "신" },
  月: { en: "Yue", ko: "웨" },
  星: { en: "Xing", ko: "싱" },
  辰: { en: "Chen", ko: "천" },
  光: { en: "Guang", ko: "광" },
  耀: { en: "Yao", ko: "야오" },
  家: { en: "Jia", ko: "자" },
  成: { en: "Cheng", ko: "청" },
  功: { en: "Gong", ko: "궁" },
  利: { en: "Li", ko: "리" },
  民: { en: "Min", ko: "민" },
  生: { en: "Sheng", ko: "성" },
  顺: { en: "Shun", ko: "순" },
  达: { en: "Da", ko: "다" },
  远: { en: "Yuan", ko: "위안" },
  志: { en: "Zhi", ko: "즈" },
  新: { en: "Xin", ko: "신" },
  青: { en: "Qing", ko: "칭" },
  松: { en: "Song", ko: "쑹" },
  柏: { en: "Bai", ko: "바이" },
  竹: { en: "Zhu", ko: "주" },
  菊: { en: "Ju", ko: "쥐" },
  荷: { en: "He", ko: "허" }
};

function pickLocalized(
  entry: LocalizedText,
  locale: NameLocale
): string {
  return locale === "ko-KR" ? entry.ko : entry.en;
}

function normalizeLookupKey(value: string): string {
  return value
    .replace(/[、，,·（）()\s]/g, "")
    .toLowerCase();
}

const NORMALIZED_DRUG_BASES = new Map(
  Object.entries(DRUG_BASE_NAMES).map(([key, value]) => [
    normalizeLookupKey(key),
    value
  ])
);

const NORMALIZED_HERB_NAMES = new Map(
  Object.entries(HERB_NAMES).map(([key, value]) => [
    normalizeLookupKey(key),
    value
  ])
);

function lookupDrugBase(value: string): LocalizedText | undefined {
  return (
    DRUG_BASE_NAMES[value] ||
    NORMALIZED_DRUG_BASES.get(normalizeLookupKey(value))
  );
}

function lookupDrugForm(
  value: string
): [string, LocalizedText] | undefined {
  return DRUG_FORM_NAMES.find(([form]) => value.endsWith(form));
}

export function localizeDrugNameFromDictionary(
  value: string,
  locale: NameLocale
): string | null {
  const source = String(value || "").trim();
  if (!source || locale === "zh-CN" || !/\p{Script=Han}/u.test(source)) {
    return null;
  }
  if (FULL_DRUG_OVERRIDES[source]) {
    return pickLocalized(FULL_DRUG_OVERRIDES[source], locale);
  }
  const exactBase = lookupDrugBase(source);
  if (exactBase) return pickLocalized(exactBase, locale);
  const formMatch = lookupDrugForm(source);
  if (!formMatch) return null;
  const [formZh, formLocalized] = formMatch;
  const baseSource = source.slice(0, -formZh.length).trim();
  const base = lookupDrugBase(baseSource);
  if (!base) return null;
  if (locale === "ko-KR") {
    return `${base.ko}${formLocalized.ko}`;
  }
  return `${base.en} ${formLocalized.en}`;
}

export function localizeHerbNameFromDictionary(
  value: string,
  locale: NameLocale
): string | null {
  const source = String(value || "").trim();
  if (!source || locale === "zh-CN" || !/\p{Script=Han}/u.test(source)) {
    return null;
  }
  const entry =
    HERB_NAMES[source] ||
    NORMALIZED_HERB_NAMES.get(normalizeLookupKey(source));
  return entry ? pickLocalized(entry, locale) : null;
}

const GENERIC_PERSON_NAMES: Record<string, LocalizedText> = {
  老人: { en: "Older adult", ko: "어르신" },
  老人端: { en: "Elder", ko: "어르신 모드" },
  家属: { en: "Family", ko: "가족" },
  照护者: { en: "Caregiver", ko: "돌봄 제공자" },
  紧急联系人: { en: "Emergency contact", ko: "긴급 연락처" },
  管理员: { en: "Administrator", ko: "관리자" },
  后台管理员: { en: "Administrator", ko: "관리자" },
  系统管理员: { en: "System Administrator", ko: "시스템 관리자" },
  患者: { en: "Patient", ko: "환자" },
  用户: { en: "User", ko: "사용자" },
  医生: { en: "Doctor", ko: "의사" },
  药师: { en: "Pharmacist", ko: "약사" },
  护士: { en: "Nurse", ko: "간호사" }
};

function localizedGivenName(
  value: string,
  locale: NameLocale
): string | null {
  const chars = Array.from(value);
  if (!chars.length) return null;
  const translated = chars.map((char) => GIVEN_NAME_CHARS[char]);
  if (translated.some((item) => !item)) return null;
  if (locale === "ko-KR") {
    return translated.map((item) => item!.ko).join("");
  }
  return translated
    .map((item) => item!.en)
    .join("")
    .replace(/(^|[-'])([a-z])/g, (_match, prefix, letter) =>
      `${prefix}${letter.toUpperCase()}`
    );
}

export function localizePersonNameFromDictionary(
  value: string,
  locale: NameLocale
): string | null {
  const source = String(value || "").trim();
  if (!source || locale === "zh-CN" || !/\p{Script=Han}/u.test(source)) {
    return null;
  }
  const generic =
    GENERIC_PERSON_NAMES[source] ||
    GENERIC_PERSON_NAMES[source.replace(/端$/, "")];
  if (generic) return pickLocalized(generic, locale);

  const honorificKey = Object.keys(HONORIFICS)
    .sort((left, right) => right.length - left.length)
    .find((key) => source.endsWith(key));
  if (honorificKey) {
    const prefix = source.slice(0, -honorificKey.length);
    const honorific = HONORIFICS[honorificKey];
    const surname =
      prefix.length === 2
        ? COMPOUND_SURNAMES[prefix]
        : prefix.length === 1
          ? SURNAMES[prefix]
          : undefined;
    if (surname) {
      return locale === "ko-KR"
        ? `${surname.ko} ${honorific.koSuffix}`
        : `${honorific.enPrefix} ${surname.en}`;
    }
    const givenPrefix = prefix.length >= 2 ? prefix : "";
    if (givenPrefix && SURNAMES[givenPrefix[0]]) {
      const surnamePart = SURNAMES[givenPrefix[0]];
      const givenPart = localizedGivenName(givenPrefix.slice(1), locale);
      if (givenPart) {
        return locale === "ko-KR"
          ? `${surnamePart.ko}${givenPart} ${honorific.koSuffix}`
          : `${honorific.enPrefix} ${surnamePart.en} ${givenPart}`;
      }
    }
  }

  const familiar = source.match(/^(老|小)([\u4e00-\u9fff])$/u);
  if (familiar && SURNAMES[familiar[2]]) {
    const surname = SURNAMES[familiar[2]];
    if (locale === "ko-KR") {
      return `${familiar[1] === "老" ? "라오" : "샤오"}${surname.ko}`;
    }
    return `${familiar[1] === "老" ? "Lao" : "Xiao"} ${surname.en}`;
  }

  const chars = Array.from(source);
  let surname: LocalizedText | undefined;
  let givenStart = 0;
  if (
    chars.length >= 3 &&
    COMPOUND_SURNAMES[`${chars[0]}${chars[1]}`]
  ) {
    surname = COMPOUND_SURNAMES[`${chars[0]}${chars[1]}`];
    givenStart = 2;
  } else if (chars.length >= 2 && SURNAMES[chars[0]]) {
    surname = SURNAMES[chars[0]];
    givenStart = 1;
  }
  if (!surname) return null;
  const given = localizedGivenName(
    chars.slice(givenStart).join(""),
    locale
  );
  if (!given) return null;
  return locale === "ko-KR"
    ? `${surname.ko}${given}`
    : `${surname.en} ${given}`;
}

const UNIT_EN: Record<
  string,
  { singular: string; plural: string; measured?: boolean }
> = {
  mg: { singular: "mg", plural: "mg", measured: true },
  g: { singular: "g", plural: "g", measured: true },
  ml: { singular: "mL", plural: "mL", measured: true },
  mcg: { singular: "mcg", plural: "mcg", measured: true },
  "μg": { singular: "mcg", plural: "mcg", measured: true },
  "µg": { singular: "mcg", plural: "mcg", measured: true },
  ug: { singular: "mcg", plural: "mcg", measured: true },
  微克: { singular: "mcg", plural: "mcg", measured: true },
  毫克: { singular: "mg", plural: "mg", measured: true },
  毫升: { singular: "mL", plural: "mL", measured: true },
  克: { singular: "g", plural: "g", measured: true },
  片: { singular: "tablet", plural: "tablets" },
  粒: { singular: "capsule", plural: "capsules" },
  袋: { singular: "sachet", plural: "sachets" },
  支: { singular: "vial", plural: "vials" },
  瓶: { singular: "bottle", plural: "bottles" },
  盒: { singular: "box", plural: "boxes" },
  板: { singular: "blister pack", plural: "blister packs" },
  包: { singular: "pack", plural: "packs" },
  滴: { singular: "drop", plural: "drops" },
  次: { singular: "dose", plural: "doses" }
};

const UNIT_KO: Record<string, string> = {
  mg: "mg",
  g: "g",
  ml: "mL",
  mcg: "mcg",
  "μg": "mcg",
  "µg": "mcg",
  ug: "mcg",
  微克: "mcg",
  毫克: "mg",
  毫升: "mL",
  克: "g",
  片: "정",
  粒: "캡슐",
  袋: "포",
  支: "바이알",
  瓶: "병",
  盒: "상자",
  板: "시트",
  包: "팩",
  滴: "방울",
  次: "회"
};

function translateUnitPart(
  part: string,
  locale: NameLocale,
  bareUnit: boolean
): string | null {
  const source = part.trim();
  const unitPattern = "mg|g|ml|mL|mcg|μg|µg|ug|微克|毫克|毫升|克|片|粒|袋|支|瓶|盒|板|包|滴|次";
  const match = source.match(
    new RegExp(
      bareUnit
        ? `^(${unitPattern})$`
        : `^(\\d+(?:\\.\\d+)?)\\s*(${unitPattern})$`,
      "i"
    )
  );
  if (!match) return null;
  const amount = bareUnit ? "" : match[1];
  const rawUnit = bareUnit ? match[1] : match[2];
  const unitKey = rawUnit.toLowerCase();
  if (locale === "ko-KR") {
    const unit = UNIT_KO[rawUnit] || UNIT_KO[unitKey];
    if (!unit) return null;
    return `${amount}${unit}`;
  }
  const unit = UNIT_EN[rawUnit] || UNIT_EN[unitKey];
  if (!unit) return null;
  if (!amount) return unit.singular;
  const counted =
    unit.measured || Number(amount) === 1
      ? unit.singular
      : unit.plural;
  return `${amount} ${counted}`;
}

export function localizeMedicationValueFromDictionary(
  value: string,
  locale: NameLocale
): string | null {
  const source = String(value || "").trim();
  if (!source || locale === "zh-CN") return null;
  if (!/[片粒袋支瓶盒板包滴次毫克升μgµm]/iu.test(source)) return null;
  if (!/\d/.test(source)) return null;
  const parts = source.split("/").map((part) => part.trim());
  if (parts.length > 2) return null;
  const numerator = translateUnitPart(parts[0], locale, false);
  if (!numerator) return null;
  if (parts.length === 1) return numerator;
  const denominator = translateUnitPart(parts[1], locale, true);
  if (!denominator) return null;
  return `${numerator}/${denominator}`;
}

const REVERSE_EN_UNITS: Record<string, string> = {
  tablet: "片",
  tablets: "片",
  capsule: "粒",
  capsules: "粒",
  sachet: "袋",
  sachets: "袋",
  vial: "支",
  vials: "支",
  bottle: "瓶",
  bottles: "瓶",
  box: "盒",
  boxes: "盒",
  "blister pack": "板",
  "blister packs": "板",
  pack: "包",
  packs: "包",
  drop: "滴",
  drops: "滴",
  dose: "次",
  doses: "次"
};

const REVERSE_KO_UNITS: Record<string, string> = {
  정: "片",
  캡슐: "粒",
  포: "袋",
  바이알: "支",
  병: "瓶",
  상자: "盒",
  시트: "板",
  팩: "包",
  방울: "滴",
  회: "次"
};

function reverseMedicationValuePart(part: string): string | null {
  const source = part.trim();
  if (!source) return null;
  const measured = source.match(
    /^(\d+(?:\.\d+)?)?\s*(mg|mcg|μg|µg|ug|g|ml)$/i
  );
  if (measured) {
    const lowerUnit = measured[2].toLowerCase();
    const unit = ["mcg", "ug", "μg", "µg"].includes(
      lowerUnit
    )
      ? "μg"
      : lowerUnit;
    return `${measured[1] || ""}${unit}`;
  }
  const english = source.match(
    /^(\d+(?:\.\d+)?)?\s*([a-z]+(?:\s+[a-z]+)?)$/i
  );
  if (english) {
    const unit = REVERSE_EN_UNITS[english[2].toLowerCase()];
    if (unit) return `${english[1] || ""}${unit}`;
  }
  const korean = source.match(
    /^(\d+(?:\.\d+)?)?\s*(정|캡슐|포|바이알|병|상자|시트|팩|방울|회)$/u
  );
  if (korean) {
    const unit = REVERSE_KO_UNITS[korean[2]];
    if (unit) return `${korean[1] || ""}${unit}`;
  }
  return null;
}

export function localizeMedicationValueToChinese(value: string): string {
  const source = String(value || "").trim();
  if (!source || /\p{Script=Han}/u.test(source)) return source;
  const parts = source.split("/").map((part) => part.trim());
  if (parts.length > 2) return source;
  const converted = parts.map(reverseMedicationValuePart);
  if (converted.some((part) => !part)) return source;
  return converted.join("/");
}

export function translateNameNodeSync(
  value: string,
  locale: NameLocale
): string | null {
  if (locale === "zh-CN") return null;
  const source = String(value || "").trim();
  if (!source || !/\p{Script=Han}/u.test(source)) return null;
  return (
    localizeHerbNameFromDictionary(source, locale) ||
    localizeDrugNameFromDictionary(source, locale) ||
    localizePersonNameFromDictionary(source, locale) ||
    localizeMedicationValueFromDictionary(source, locale)
  );
}
