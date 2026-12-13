import React, { useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronDown,
  ChevronRight,
  Cpu,
  Download,
  Package,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { PRESET_ICS, type PresetICEntry } from '../../constants/presetICs';
import { useCircuitStore } from '../../store/useCircuitStore';
import {
  PALETTE_ITEMS,
  type CircuitComponent,
  type ComponentCategory,
  type ComponentType,
  type CustomICTemplate,
  type MyICGroupTemplate,
  type PaletteItemMeta,
} from '../../types/circuit';
import { createEmptyDIPTemplate } from '../../utils/geometry';
import { SymbolRenderer } from '../symbols/SymbolRenderer';

const CATEGORY_META: Array<{ id: ComponentCategory; label: string }> = [
  { id: 'sources', label: '電源・基準' },
  { id: 'passive', label: '受動・半導体 (新JIS)' },
  { id: 'transistors', label: '半導体・トランジスタ' },
  { id: 'logic_mil', label: '論理ゲート・FF (MIL)' },
  { id: 'logic_jis', label: '論理ゲート (新JIS)' },
  { id: 'instruments', label: '計測器・電源ポート' },
  { id: 'ic', label: 'IC・内部回路' },
  { id: 'annotation', label: 'テキスト・注記' },
];

/** Search keywords/aliases per component type for intuitive Japanese & English lookup */
const COMPONENT_SEARCH_ALIASES: Partial<Record<ComponentType, string>> = {
  dc_source: '直流 電源 電池 バッテリー dc battery power',
  ac_source: '交流 電源 正弦波 サイン波 ac sine',
  gnd: 'グランド アース 接地 0v ground earth',
  gnd_slash: 'グランド アース 接地 斜線 4本 ground earth',
  node_dot: '接続端子 ドット 黒丸 接続点 ノード ジャンクション dot node junction',
  resistor: '抵抗 抵抗器 レジスタ r ohm オーム 新jis',
  resistor_variable: '可変抵抗 ボリューム vr バリオーム 半固定',
  potentiometer: 'ポテンショメータ ボリューム 可変抵抗 3端子 vr',
  capacitor: 'コンデンサ キャパシタ c 無極性',
  capacitor_polarized: '電解コンデンサ 有極性 ケミコン コンデンサ polarized',
  capacitor_variable: '可変コンデンサ バリコン トリマ vc',
  inductor: 'コイル インダクタ チョーク l',
  diode: 'ダイオード 整流 diode d',
  zener_diode: 'ツェナー 定電圧 ダイオード zener zd',
  led: '発光ダイオード ランプ led',
  switch_spst: 'スイッチ a接点 spst sw 単極',
  switch_spdt: 'スイッチ c接点 切替 spdt sw',
  voltmeter: '電圧計 ボルトメータ 計測器 v',
  ammeter: '電流計 アンメータ 計測器 a',
  osc_probe: 'オシロスコープ プローブ 観測 測定 ch',
  power_port: '電源 ポート vcc vdd +5v 供給',
  transistor_npn: 'npn トランジスタ tr バイポーラ bjt 2sc1815',
  transistor_pnp: 'pnp トランジスタ tr バイポーラ bjt 2sa1015',
  phototransistor: 'フォトトランジスタ 受光 光 センサ pt',
  opamp: 'オペアンプ 演算増幅器 増幅 opamp lm358',
  logic_and_mil: 'and アンド 論理積 ゲート mil',
  logic_or_mil: 'or オア 論理和 ゲート mil',
  logic_not_mil: 'not ノット インバータ 否定 反転 inverter mil',
  logic_nand_mil: 'nand ナンド 否定論理積 mil',
  logic_nor_mil: 'nor ノア 否定論理和 mil',
  logic_xor_mil: 'xor eor exor 排他的論理和 mil',
  logic_schmitt_not: 'シュミット トリガ インバータ not ヒステリシス schmitt',
  logic_neg_and: '負論理 and 否定入力 イネーブル',
  ff_rs: 'rs フリップフロップ ff ラッチ 順序回路',
  ff_d: 'd フリップフロップ ff ラッチ 順序回路',
  ff_t: 't フリップフロップ ff カウンタ 順序回路',
  jk_ff_std: 'jk フリップフロップ ff 標準 左クロック cp カウンタ',
  jk_ff: 'jk フリップフロップ ff ic内部 上クロック cp 74ls76',
  logic_and_jis: 'and アンド 論理積 ゲート 新jis',
  logic_or_jis: 'or オア 論理和 ゲート 新jis',
  logic_not_jis: 'not ノット インバータ 否定 反転 inverter 新jis',
  logic_nand_jis: 'nand ナンド 否定論理積 新jis',
  logic_nor_jis: 'nor ノア 否定論理和 新jis',
  logic_xor_jis: 'xor eor exor 排他的論理和 新jis',
  ic_frame: 'ic 内部 フレーム 破線 枠 等価回路',
  ic_terminal: '外部 端子 白丸 ポート terminal',
  text_label: 'テキスト ラベル 文字 注記 上線 下付き text label',
};

/** Normalize Japanese/ASCII text for case-, width-, and kana-insensitive matching */
function normalizeSearchText(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u3041-\u3096]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) + 0x60)
    )
    .trim();
}

const favSymbolKey = (type: ComponentType) => `symbol:${type}`;
const favPresetKey = (id: string) => `preset:${id}`;
const favMyICKey = (id: string) => `myic:${id}`;

const PalettePreviewSvg: React.FC<{
  type: ComponentType;
  customICData?: CustomICTemplate;
}> = ({ type, customICData }) => {
  const fontSettings = useCircuitStore((s) => s.project.settings.font);

  const previewComponent: CircuitComponent = {
    id: `preview_${type}`,
    type,
    x: 0,
    y: 0,
    rotation: 0,
    label:
      type === 'text_label'
        ? 'Q_0'
        : type === 'power_port'
          ? 'Vcc'
          : type === 'osc_probe'
            ? 'CH1'
            : '',
    value: customICData ? customICData.modelName : '',
    showLabel:
      type === 'text_label' || type === 'power_port' || type === 'osc_probe',
    showValue: false,
    showCircle: true,
    italic: type === 'text_label',
    customICData,
    frameData:
      type === 'ic_frame'
        ? { width: 80, height: 50, lineStyle: 'dashed' }
        : undefined,
  };

  let viewBox = '-52 -32 104 64';
  if (type === 'dc_source' || type === 'ac_source') {
    viewBox = '-32 -48 64 96';
  } else if (type === 'potentiometer') {
    viewBox = '-48 -46 96 72';
  } else if (type === 'osc_probe' || type === 'power_port') {
    viewBox = '-26 -26 52 52';
  } else if (type === 'gnd' || type === 'gnd_slash') {
    viewBox = '-26 -26 52 44';
  } else if (type === 'node_dot') {
    viewBox = '-20 -16 40 32';
  } else if (
    type === 'transistor_npn' ||
    type === 'transistor_pnp' ||
    type === 'phototransistor'
  ) {
    viewBox = '-46 -46 86 92';
  } else if (type === 'opamp') {
    viewBox = '-66 -40 132 80';
  } else if (
    type === 'jk_ff' ||
    type === 'jk_ff_std' ||
    type === 'ff_rs' ||
    type === 'ff_d' ||
    type === 'ff_t'
  ) {
    viewBox = '-68 -66 136 132';
  } else if (type.startsWith('logic_')) {
    viewBox = '-68 -40 136 80';
  } else if (type === 'ic_frame') {
    viewBox = '-8 -10 96 70';
  } else if (type === 'ic_terminal') {
    viewBox = '-20 -16 40 32';
  } else if (type === 'text_label') {
    viewBox = '-30 -18 60 36';
  } else if (type === 'custom_ic' && customICData) {
    const hw = customICData.bodyWidth / 2 + 28;
    const hh = customICData.bodyHeight / 2 + 28;
    viewBox = `${-hw} ${-hh} ${hw * 2} ${hh * 2}`;
  }

  return (
    <svg viewBox={viewBox} className="w-12 h-8 shrink-0 overflow-visible">
      <SymbolRenderer component={previewComponent} fontSettings={fontSettings} />
    </svg>
  );
};

export const ComponentPalette: React.FC = () => {
  const {
    project,
    myICTemplates,
    favoriteItems,
    toggleFavoriteItem,
    placingType,
    placingCustomICId,
    placingInlineIC,
    placingGroupTemplate,
    setPlacingComponent,
    setPlacingInlineIC,
    setPlacingGroupTemplate,
    setCustomICModalOpen,
    deleteCustomICTemplate,
    renameMyICTemplate,
    deleteMyICTemplate,
    importMyICTemplates,
    showToast,
  } = useCircuitStore();

  const [searchQuery, setSearchQuery] = useState('');

  // Start with every palette category collapsed on initial load (favorites expanded)
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {
      favorites: false,
      preset_ics: true,
      my_ics: true,
      custom_ics: true,
    };
    for (const cat of CATEGORY_META) {
      initial[cat.id] = true;
    }
    return initial;
  });
  const [dipPinCount, setDipPinCount] = useState<number>(16);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const quickDipTemplate = createEmptyDIPTemplate(dipPinCount, {
    showPinNumbers: undefined,
  });

  const isQuickDipActive =
    placingInlineIC?.id === quickDipTemplate.id;

  const activateQuickDip = (count: number) => {
    const even = Math.max(4, Math.min(40, Math.round(count / 2) * 2));
    setDipPinCount(even);
    setPlacingInlineIC(createEmptyDIPTemplate(even, { showPinNumbers: undefined }));
  };

  const toggleCategory = (id: string) => {
    setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleDragStart = (
    e: React.DragEvent,
    type: ComponentType,
    customICTemplateId?: string
  ) => {
    e.dataTransfer.setData(
      'application/editto-component',
      JSON.stringify({ type, customICTemplateId })
    );
    e.dataTransfer.effectAllowed = 'copy';
  };

  const handleSelectPresetIC = (entry: PresetICEntry) => {
    if (entry.kind === 'group' && entry.groupTemplate) {
      const isSame = placingGroupTemplate?.id === entry.groupTemplate.id;
      setPlacingGroupTemplate(isSame ? null : entry.groupTemplate);
    } else if (entry.kind === 'custom_ic' && entry.icTemplate) {
      const isSame = placingInlineIC?.id === entry.icTemplate.id;
      setPlacingInlineIC(isSame ? null : entry.icTemplate);
    } else if (entry.kind === 'component' && entry.componentType) {
      const isSame = placingType === entry.componentType;
      setPlacingComponent(isSame ? null : entry.componentType);
    }
  };

  const handleExportMyICJson = () => {
    if (myICTemplates.length === 0) {
      showToast('書き出すマイICテンプレートがありません', 'info');
      return;
    }
    const blob = new Blob([JSON.stringify(myICTemplates, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'editto-my-ics.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`${myICTemplates.length}件のマイICをJSONで書き出しました`, 'success');
  };

  const handleImportMyICJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as MyICGroupTemplate[] | MyICGroupTemplate;
      const list = Array.isArray(parsed) ? parsed : [parsed];
      const count = importMyICTemplates(list);
      if (count > 0) {
        showToast(`${count}件のマイICを読み込みました`, 'success');
      } else {
        showToast('有効なマイICデータが見つかりませんでした', 'error');
      }
    } catch {
      showToast('JSONファイルの読み込みに失敗しました', 'error');
    }
  };

  const hasAnyPlacement = Boolean(
    placingType || placingInlineIC || placingGroupTemplate
  );

  const favoriteSet = useMemo(() => new Set(favoriteItems), [favoriteItems]);

  const normalizedTokens = useMemo(() => {
    const norm = normalizeSearchText(searchQuery);
    return norm ? norm.split(/\s+/).filter(Boolean) : [];
  }, [searchQuery]);
  const isSearching = normalizedTokens.length > 0;

  const matchesQuery = (haystack: string): boolean => {
    if (normalizedTokens.length === 0) return true;
    const norm = normalizeSearchText(haystack);
    return normalizedTokens.every((tok) => norm.includes(tok));
  };

  const searchResults = useMemo(() => {
    if (!isSearching) return null;
    const symbols = PALETTE_ITEMS.filter((item) => {
      const catLabel =
        CATEGORY_META.find((c) => c.id === item.category)?.label ?? '';
      const aliases = COMPONENT_SEARCH_ALIASES[item.type] ?? '';
      return matchesQuery(
        `${item.name} ${item.type} ${item.defaultPrefix} ${item.defaultValue} ${catLabel} ${aliases}`
      );
    });
    const showQuickDip = matchesQuery(
      'dip パッケージ枠 空き枠 ic 8 14 16 20ピン 汎用'
    );
    const presets = PRESET_ICS.filter((entry) =>
      matchesQuery(
        `${entry.name} ${entry.subtitle} ${entry.groupTemplate?.description ?? ''} ic 定番 プリセット`
      )
    );
    const myICs = myICTemplates.filter((tpl) =>
      matchesQuery(`${tpl.name} ${tpl.description ?? ''} マイic`)
    );
    const customICs = project.customICTemplates.filter((tpl) =>
      matchesQuery(`${tpl.modelName} ${tpl.description ?? ''} カスタムic dip sip`)
    );
    const total =
      symbols.length +
      (showQuickDip ? 1 : 0) +
      presets.length +
      myICs.length +
      customICs.length;
    return { symbols, showQuickDip, presets, myICs, customICs, total };
  }, [isSearching, myICTemplates, normalizedTokens, project.customICTemplates]);

  const resolvedFavorites = useMemo(() => {
    const symbols: PaletteItemMeta[] = [];
    const presets: PresetICEntry[] = [];
    const myICs: MyICGroupTemplate[] = [];

    for (const key of favoriteItems) {
      if (key.startsWith('symbol:')) {
        const type = key.slice('symbol:'.length) as ComponentType;
        const found = PALETTE_ITEMS.find((i) => i.type === type);
        if (found) symbols.push(found);
      } else if (key.startsWith('preset:')) {
        const id = key.slice('preset:'.length);
        const found = PRESET_ICS.find((p) => p.id === id);
        if (found) presets.push(found);
      } else if (key.startsWith('myic:')) {
        const id = key.slice('myic:'.length);
        const found = myICTemplates.find((m) => m.id === id);
        if (found) myICs.push(found);
      }
    }
    return {
      symbols,
      presets,
      myICs,
      total: symbols.length + presets.length + myICs.length,
    };
  }, [favoriteItems, myICTemplates]);

  const renderSymbolTile = (item: PaletteItemMeta, keyPrefix = '') => {
    const isActive =
      placingType === item.type &&
      placingCustomICId === null &&
      placingInlineIC === null;
    const favKey = favSymbolKey(item.type);
    const isFav = favoriteSet.has(favKey);

    return (
      <div
        key={`${keyPrefix}${item.type}`}
        draggable
        onDragStart={(e) => handleDragStart(e, item.type)}
        onClick={() => setPlacingComponent(isActive ? null : item.type)}
        className={`group relative flex flex-col items-center justify-center p-1.5 rounded-md border text-center transition-all cursor-grab active:cursor-grabbing ${
          isActive
            ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-500'
            : 'border-slate-200/80 hover:border-blue-300 hover:bg-slate-50'
        }`}
        title={`${item.name}（クリックまたはドラッグで配置）`}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleFavoriteItem(favKey);
          }}
          className={`absolute top-0.5 right-0.5 p-0.5 rounded transition-opacity ${
            isFav
              ? 'opacity-100 text-amber-500 hover:text-amber-600'
              : 'opacity-0 group-hover:opacity-100 text-slate-300 hover:text-amber-500'
          }`}
          title={isFav ? 'お気に入りから解除' : 'お気に入りに追加'}
        >
          <Star className={`w-3 h-3 ${isFav ? 'fill-amber-400' : ''}`} />
        </button>
        <PalettePreviewSvg type={item.type} />
        <span className="text-[10px] leading-tight text-slate-700 mt-1 line-clamp-1">
          {item.name}
        </span>
      </div>
    );
  };

  const renderPresetRow = (entry: PresetICEntry, keyPrefix = '') => {
    const isActive =
      (entry.kind === 'group' &&
        placingGroupTemplate?.id === entry.groupTemplate?.id) ||
      (entry.kind === 'custom_ic' &&
        placingInlineIC?.id === entry.icTemplate?.id) ||
      (entry.kind === 'component' && placingType === entry.componentType);
    const favKey = favPresetKey(entry.id);
    const isFav = favoriteSet.has(favKey);

    return (
      <div
        key={`${keyPrefix}${entry.id}`}
        onClick={() => handleSelectPresetIC(entry)}
        className={`group w-full flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-md border text-left cursor-pointer transition-all ${
          isActive
            ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-500'
            : 'border-slate-200/80 hover:border-blue-300 hover:bg-slate-50'
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-semibold text-slate-800 truncate">
            {entry.name}
          </div>
          <div className="text-[10px] text-slate-500 truncate">
            {entry.subtitle}
          </div>
        </div>
        <span
          className={`shrink-0 text-[9px] px-1.5 py-0.5 rounded font-medium ${
            entry.kind === 'group'
              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              : 'bg-slate-100 text-slate-600'
          }`}
        >
          {entry.kind === 'group' ? '内部付' : '記号'}
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleFavoriteItem(favKey);
          }}
          className={`p-0.5 rounded shrink-0 transition-opacity ${
            isFav
              ? 'opacity-100 text-amber-500 hover:text-amber-600'
              : 'opacity-0 group-hover:opacity-100 text-slate-300 hover:text-amber-500'
          }`}
          title={isFav ? 'お気に入りから解除' : 'お気に入りに追加'}
        >
          <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-amber-400' : ''}`} />
        </button>
      </div>
    );
  };

  const renderMyICRow = (
    tpl: MyICGroupTemplate,
    keyPrefix = '',
    showEditActions = true
  ) => {
    const isActive = placingGroupTemplate?.id === tpl.id;
    const favKey = favMyICKey(tpl.id);
    const isFav = favoriteSet.has(favKey);

    return (
      <div
        key={`${keyPrefix}${tpl.id}`}
        onClick={() => setPlacingGroupTemplate(isActive ? null : tpl)}
        className={`group flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-md border cursor-pointer transition-all ${
          isActive
            ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-500'
            : 'border-slate-200 hover:border-blue-300 hover:bg-slate-50'
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-semibold text-slate-800 truncate">
            {tpl.name}
          </div>
          {tpl.description && (
            <div className="text-[10px] text-slate-500 truncate">
              {tpl.description}
            </div>
          )}
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          {showEditActions && (
            <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const next = window.prompt('マイICの名前を変更:', tpl.name);
                  if (next && next.trim()) {
                    renameMyICTemplate(tpl.id, next.trim());
                  }
                }}
                className="p-1 text-slate-400 hover:text-blue-600"
                title="名前変更"
              >
                <Pencil className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  deleteMyICTemplate(tpl.id);
                }}
                className="p-1 text-slate-400 hover:text-red-600"
                title="マイIC削除"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleFavoriteItem(favKey);
            }}
            className={`p-0.5 rounded transition-opacity ${
              isFav
                ? 'opacity-100 text-amber-500 hover:text-amber-600'
                : 'opacity-0 group-hover:opacity-100 text-slate-300 hover:text-amber-500'
            }`}
            title={isFav ? 'お気に入りから解除' : 'お気に入りに追加'}
          >
            <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-amber-400' : ''}`} />
          </button>
        </div>
      </div>
    );
  };

  return (
    <aside className="w-60 bg-slate-50 border-r border-slate-200 flex flex-col h-full shrink-0 overflow-hidden">
      <div className="px-3 py-2.5 border-b border-slate-200 bg-white flex items-center justify-between shrink-0">
        <span className="text-xs font-semibold text-slate-700 tracking-wide">
          部品パレット
        </span>
        {hasAnyPlacement && (
          <button
            type="button"
            onClick={() => setPlacingComponent(null)}
            className="text-[11px] text-blue-600 hover:text-blue-800 font-medium"
          >
            選択解除
          </button>
        )}
      </div>

      {/* Real-time Component & IC Search Bar */}
      <div className="px-2 py-2 bg-white border-b border-slate-200 shrink-0">
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="部品・ICを検索..."
            className="w-full pl-7 pr-6 py-1.5 text-xs bg-slate-50 focus:bg-white border border-slate-200 focus:border-blue-400 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-400 text-slate-800 placeholder:text-slate-400"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-1.5 p-0.5 text-slate-400 hover:text-slate-700 rounded"
              title="検索をクリア"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-2">
        {/* Search Results Mode */}
        {isSearching && searchResults ? (
          searchResults.total === 0 ? (
            <div className="py-8 px-3 text-center text-xs text-slate-400">
              一致する部品が見つかりません
            </div>
          ) : (
            <div className="space-y-2.5">
              {searchResults.symbols.length > 0 && (
                <div className="bg-white border border-slate-200/80 rounded-lg p-1.5 space-y-1.5">
                  <div className="px-1 text-[10px] font-semibold text-slate-500">
                    電子部品 ({searchResults.symbols.length})
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {searchResults.symbols.map((item) =>
                      renderSymbolTile(item, 'search_')
                    )}
                  </div>
                </div>
              )}

              {searchResults.showQuickDip && (
                <div className="bg-white border border-slate-200/80 rounded-lg p-1.5 space-y-1.5">
                  <div className="px-1 text-[10px] font-semibold text-slate-500">
                    ICパッケージ枠
                  </div>
                  <div
                    onClick={() =>
                      setPlacingInlineIC(
                        isQuickDipActive ? null : quickDipTemplate
                      )
                    }
                    className={`p-2 rounded-md border cursor-pointer transition-all ${
                      isQuickDipActive
                        ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-500'
                        : 'border-slate-200/80 hover:border-blue-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <PalettePreviewSvg
                        type="custom_ic"
                        customICData={{
                          ...quickDipTemplate,
                          showPinNumbers:
                            project.settings.defaults.dipDefaultShowPinNumbers,
                        }}
                      />
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-slate-800">
                          DIPパッケージ枠
                        </div>
                        <div className="text-[9px] text-slate-500">
                          空き枠 ({dipPinCount}ピン・即配置)
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {searchResults.presets.length > 0 && (
                <div className="bg-white border border-slate-200/80 rounded-lg p-1.5 space-y-1">
                  <div className="px-1 text-[10px] font-semibold text-slate-500">
                    定番ICプリセット ({searchResults.presets.length})
                  </div>
                  {searchResults.presets.map((entry) =>
                    renderPresetRow(entry, 'search_')
                  )}
                </div>
              )}

              {searchResults.myICs.length > 0 && (
                <div className="bg-white border border-slate-200/80 rounded-lg p-1.5 space-y-1">
                  <div className="px-1 text-[10px] font-semibold text-slate-500">
                    マイIC ({searchResults.myICs.length})
                  </div>
                  {searchResults.myICs.map((tpl) =>
                    renderMyICRow(tpl, 'search_', false)
                  )}
                </div>
              )}

              {searchResults.customICs.length > 0 && (
                <div className="bg-white border border-slate-200/80 rounded-lg p-1.5 space-y-1">
                  <div className="px-1 text-[10px] font-semibold text-slate-500">
                    カスタムIC ({searchResults.customICs.length})
                  </div>
                  {searchResults.customICs.map((tpl) => {
                    const isActive =
                      placingType === 'custom_ic' && placingCustomICId === tpl.id;
                    return (
                      <div
                        key={`search_cic_${tpl.id}`}
                        onClick={() =>
                          setPlacingComponent(
                            isActive ? null : 'custom_ic',
                            isActive ? null : tpl.id
                          )
                        }
                        className={`flex items-center gap-2 p-1.5 rounded-md border cursor-pointer transition-all ${
                          isActive
                            ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-500'
                            : 'border-slate-200 hover:border-blue-300 hover:bg-slate-50'
                        }`}
                      >
                        <PalettePreviewSvg type="custom_ic" customICData={tpl} />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-800 truncate">
                            {tpl.modelName}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )
        ) : (
        <>
        {/* Pinned Favorites Section (expanded by default when >= 1 favorite exists) */}
        {resolvedFavorites.total > 0 && (
          <div className="bg-amber-50/50 border border-amber-200/80 rounded-lg overflow-hidden">
            <button
              type="button"
              onClick={() => toggleCategory('favorites')}
              className="w-full px-2.5 py-2 flex items-center justify-between text-xs font-semibold text-amber-900 hover:bg-amber-50 transition-colors"
            >
              <span className="flex items-center gap-1.5">
                <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                お気に入り ({resolvedFavorites.total})
              </span>
              {collapsed['favorites'] ? (
                <ChevronRight className="w-3.5 h-3.5 text-amber-600" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-amber-600" />
              )}
            </button>

            {!collapsed['favorites'] && (
              <div className="p-1.5 pt-0 space-y-1.5">
                {resolvedFavorites.symbols.length > 0 && (
                  <div className="grid grid-cols-2 gap-1.5 bg-white/80 p-1 rounded-md">
                    {resolvedFavorites.symbols.map((item) =>
                      renderSymbolTile(item, 'fav_')
                    )}
                  </div>
                )}
                {resolvedFavorites.presets.length > 0 && (
                  <div className="space-y-1 bg-white/80 p-1 rounded-md">
                    {resolvedFavorites.presets.map((entry) =>
                      renderPresetRow(entry, 'fav_')
                    )}
                  </div>
                )}
                {resolvedFavorites.myICs.length > 0 && (
                  <div className="space-y-1 bg-white/80 p-1 rounded-md">
                    {resolvedFavorites.myICs.map((tpl) =>
                      renderMyICRow(tpl, 'fav_', false)
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {CATEGORY_META.map((cat) => {
          const items = PALETTE_ITEMS.filter((i) => i.category === cat.id);
          const isCollapsed = Boolean(collapsed[cat.id]);

          return (
            <div
              key={cat.id}
              className="bg-white border border-slate-200/80 rounded-lg overflow-hidden"
            >
              <button
                type="button"
                onClick={() => toggleCategory(cat.id)}
                className="w-full px-2.5 py-2 flex items-center justify-between text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <span>{cat.label}</span>
                {isCollapsed ? (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                )}
              </button>

              {!isCollapsed && (
                <div className="p-1.5 pt-0 space-y-1.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    {items.map((item) => renderSymbolTile(item))}
                  </div>

                  {/* Quick Empty DIP Package Frame inside IC・内部回路 category */}
                  {cat.id === 'ic' && (
                    <div
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData(
                          'application/editto-component',
                          JSON.stringify({
                            type: 'custom_ic',
                            inlineICTemplate: quickDipTemplate,
                          })
                        );
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      onClick={() =>
                        setPlacingInlineIC(
                          isQuickDipActive ? null : quickDipTemplate
                        )
                      }
                      className={`p-2 rounded-md border transition-all cursor-grab active:cursor-grabbing space-y-1.5 ${
                        isQuickDipActive
                          ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-500'
                          : 'border-slate-200/80 hover:border-blue-300 hover:bg-slate-50'
                      }`}
                      title="クリックまたはドラッグで空きDIPパッケージ枠を即座に配置"
                    >
                      <div className="flex items-center gap-2">
                        <PalettePreviewSvg
                          type="custom_ic"
                          customICData={{
                            ...quickDipTemplate,
                            showPinNumbers:
                              project.settings.defaults.dipDefaultShowPinNumbers,
                          }}
                        />
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-slate-800 leading-tight">
                            DIPパッケージ枠
                          </div>
                          <div className="text-[9px] text-slate-500">
                            空き枠 ({dipPinCount}ピン・即配置)
                          </div>
                        </div>
                      </div>

                      <div
                        className="flex items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {([8, 14, 16, 20] as const).map((cnt) => (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() => activateQuickDip(cnt)}
                            className={`flex-1 py-0.5 text-[10px] rounded border tabular-nums transition-colors ${
                              dipPinCount === cnt
                                ? 'bg-blue-600 text-white border-blue-600 font-medium'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {cnt}
                          </button>
                        ))}
                        <input
                          type="number"
                          min={4}
                          max={40}
                          step={2}
                          value={dipPinCount}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (val >= 4 && val <= 40) {
                              setDipPinCount(val);
                              if (isQuickDipActive) {
                                activateQuickDip(val);
                              }
                            }
                          }}
                          onBlur={() => {
                            const even = Math.max(
                              4,
                              Math.min(40, Math.round(dipPinCount / 2) * 2)
                            );
                            setDipPinCount(even);
                          }}
                          className="w-11 px-1 py-0.5 text-[10px] bg-white border border-slate-300 rounded text-center tabular-nums"
                          title="任意の偶数ピン数 (4〜40)"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {/* Built-in Standard IC Presets */}
        <div className="bg-white border border-slate-200/80 rounded-lg overflow-hidden">
          <button
            type="button"
            onClick={() => toggleCategory('preset_ics')}
            className="w-full px-2.5 py-2 flex items-center justify-between text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <span className="flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5 text-indigo-600" />
              定番ICプリセット
            </span>
            {collapsed['preset_ics'] ? (
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            )}
          </button>

          {!collapsed['preset_ics'] && (
            <div className="p-1.5 pt-0 space-y-1">
              {PRESET_ICS.map((entry) => renderPresetRow(entry))}
            </div>
          )}
        </div>

        {/* Saved My IC Templates (localStorage + JSON export/import) */}
        <div className="bg-white border border-slate-200/80 rounded-lg overflow-hidden">
          <div className="px-2.5 py-2 flex items-center justify-between hover:bg-slate-50 transition-colors">
            <button
              type="button"
              onClick={() => toggleCategory('my_ics')}
              className="flex-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700 text-left"
            >
              <Bookmark className="w-3.5 h-3.5 text-amber-600" />
              <span>マイIC (保存済み)</span>
            </button>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleExportMyICJson}
                className="p-1 text-slate-500 hover:text-blue-600 hover:bg-slate-100 rounded"
                title="マイIC一覧をJSON書き出し"
              >
                <Download className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="p-1 text-slate-500 hover:text-blue-600 hover:bg-slate-100 rounded"
                title="マイICをJSON読み込み"
              >
                <Upload className="w-3 h-3" />
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept=".json,application/json"
                onChange={(e) => void handleImportMyICJson(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => toggleCategory('my_ics')}
                className="p-0.5 text-slate-400"
              >
                {collapsed['my_ics'] ? (
                  <ChevronRight className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {!collapsed['my_ics'] && (
          <div className="p-1.5 pt-0 space-y-1 border-t border-slate-100">
            {myICTemplates.length === 0 ? (
              <p className="text-[10px] text-slate-400 text-center py-2 px-1 leading-relaxed">
                キャンバスでIC枠と中身を範囲選択し、右パネルの「マイICとして保存」で登録できます
              </p>
            ) : (
              myICTemplates.map((tpl) => renderMyICRow(tpl))
            )}
          </div>
          )}
        </div>

        {/* Custom DIP / SIP IC Generator Section */}
        <div className="bg-white border border-slate-200/80 rounded-lg overflow-hidden">
          <div className="px-2.5 py-2 flex items-center justify-between hover:bg-slate-50 transition-colors">
            <button
              type="button"
              onClick={() => toggleCategory('custom_ics')}
              className="flex-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700 text-left"
            >
              <Cpu className="w-3.5 h-3.5 text-blue-600" />
              <span>カスタムIC (DIP/SIP)</span>
            </button>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCustomICModalOpen(true)}
                className="inline-flex items-center gap-0.5 text-[11px] font-medium text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 px-2 py-0.5 rounded transition-colors"
              >
                <Plus className="w-3 h-3" />
                作成
              </button>
              <button
                type="button"
                onClick={() => toggleCategory('custom_ics')}
                className="p-0.5 text-slate-400"
              >
                {collapsed['custom_ics'] ? (
                  <ChevronRight className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {!collapsed['custom_ics'] && (
          <div className="p-1.5 pt-0 space-y-1.5 border-t border-slate-100">
            {project.customICTemplates.length === 0 ? (
              <button
                type="button"
                onClick={() => setCustomICModalOpen(true)}
                className="w-full py-3 px-2 border border-dashed border-slate-300 rounded-md text-[11px] text-slate-500 hover:border-blue-400 hover:text-blue-600 hover:bg-blue-50/40 transition-colors"
              >
                + 汎用DIP/SIPパッケージ作成
                <br />
                <span className="text-[10px] text-slate-400">
                  (4〜40ピン・SIP単列対応)
                </span>
              </button>
            ) : (
              project.customICTemplates.map((tpl) => {
                const isActive =
                  placingType === 'custom_ic' && placingCustomICId === tpl.id;
                return (
                  <div
                    key={tpl.id}
                    draggable
                    onDragStart={(e) => handleDragStart(e, 'custom_ic', tpl.id)}
                    onClick={() =>
                      setPlacingComponent(
                        isActive ? null : 'custom_ic',
                        isActive ? null : tpl.id
                      )
                    }
                    className={`group flex items-center justify-between gap-2 p-1.5 rounded-md border cursor-grab active:cursor-grabbing transition-all ${
                      isActive
                        ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-500'
                        : 'border-slate-200 hover:border-blue-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <PalettePreviewSvg type="custom_ic" customICData={tpl} />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-800 truncate">
                          {tpl.modelName}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {tpl.packageType === 'sip'
                            ? `SIP ${tpl.leftPinCount}ピン`
                            : tpl.orientation === 'horizontal'
                              ? `上${tpl.leftPinCount} / 下${tpl.rightPinCount} (横型)`
                              : `左${tpl.leftPinCount} / 右${tpl.rightPinCount} (縦型)`}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteCustomICTemplate(tpl.id);
                      }}
                      className="p-1 text-slate-400 hover:text-red-600 opacity-0 group-hover:opacity-100 transition-opacity"
                      title="テンプレート削除"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
          )}
        </div>
        </>
        )}
      </div>
    </aside>
  );
};
