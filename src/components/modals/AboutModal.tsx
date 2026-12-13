import React, { useState } from 'react';
import { BookOpen, ChevronDown, ChevronRight, Scale, ShieldCheck, X } from 'lucide-react';
import { useCircuitStore } from '../../store/useCircuitStore';
import { BrandLogo } from '../ui/BrandLogo';
import { UsageGuideTab } from './UsageGuideTab';

interface OssLicenseEntry {
  name: string;
  version: string;
  license: string;
  copyright: string;
  url: string;
  category: 'runtime' | 'build';
  licenseText: string;
}

const MIT_BODY = `Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

const ISC_BODY = `Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR
IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.`;

const APACHE_2_SUMMARY = `Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at:

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.`;

const OSS_LICENSES: OssLicenseEntry[] = [
  {
    name: 'react',
    version: '19.3.1',
    license: 'MIT',
    copyright: 'Copyright (c) Meta Platforms, Inc. and affiliates.',
    url: 'https://react.dev/',
    category: 'runtime',
    licenseText: `MIT License\n\nCopyright (c) Meta Platforms, Inc. and affiliates.\n\n${MIT_BODY}`,
  },
  {
    name: 'react-dom',
    version: '19.3.1',
    license: 'MIT',
    copyright: 'Copyright (c) Meta Platforms, Inc. and affiliates.',
    url: 'https://react.dev/',
    category: 'runtime',
    licenseText: `MIT License\n\nCopyright (c) Meta Platforms, Inc. and affiliates.\n\n${MIT_BODY}`,
  },
  {
    name: 'zustand',
    version: '5.1.0',
    license: 'MIT',
    copyright: 'Copyright (c) 2019 Paul Henschel',
    url: 'https://github.com/pmndrs/zustand',
    category: 'runtime',
    licenseText: `MIT License\n\nCopyright (c) 2019 Paul Henschel\n\n${MIT_BODY}`,
  },
  {
    name: 'lucide-react',
    version: '0.511.0',
    license: 'ISC',
    copyright:
      'Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2022.',
    url: 'https://lucide.dev/',
    category: 'runtime',
    licenseText: `ISC License\n\nCopyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2022.\n\n${ISC_BODY}`,
  },
  {
    name: 'tailwindcss',
    version: '4.3.5',
    license: 'MIT',
    copyright: 'Copyright (c) Tailwind Labs, Inc.',
    url: 'https://tailwindcss.com/',
    category: 'build',
    licenseText: `MIT License\n\nCopyright (c) Tailwind Labs, Inc.\n\n${MIT_BODY}`,
  },
  {
    name: '@tailwindcss/vite',
    version: '4.3.5',
    license: 'MIT',
    copyright: 'Copyright (c) Tailwind Labs, Inc.',
    url: 'https://tailwindcss.com/',
    category: 'build',
    licenseText: `MIT License\n\nCopyright (c) Tailwind Labs, Inc.\n\n${MIT_BODY}`,
  },
  {
    name: 'vite',
    version: '6.4.6',
    license: 'MIT',
    copyright: 'Copyright (c) 2019-present, VoidZero Inc. and Vite contributors',
    url: 'https://vite.dev/',
    category: 'build',
    licenseText: `MIT License\n\nCopyright (c) 2019-present, VoidZero Inc. and Vite contributors\n\n${MIT_BODY}`,
  },
  {
    name: '@vitejs/plugin-react',
    version: '4.7.0',
    license: 'MIT',
    copyright: 'Copyright (c) 2019-present, Yuxi (Evan) You and Vite contributors',
    url: 'https://github.com/vitejs/vite-plugin-react',
    category: 'build',
    licenseText: `MIT License\n\nCopyright (c) 2019-present, Yuxi (Evan) You and Vite contributors\n\n${MIT_BODY}`,
  },
  {
    name: 'typescript',
    version: '5.9.3',
    license: 'Apache-2.0',
    copyright: 'Copyright (c) Microsoft Corporation',
    url: 'https://www.typescriptlang.org/',
    category: 'build',
    licenseText: `Apache License, Version 2.0\n\nCopyright (c) Microsoft Corporation\n\n${APACHE_2_SUMMARY}`,
  },
  {
    name: '@types/react',
    version: '19.3.3',
    license: 'MIT',
    copyright: 'Copyright (c) Microsoft Corporation.',
    url: 'https://github.com/DefinitelyTyped/DefinitelyTyped',
    category: 'build',
    licenseText: `MIT License\n\nCopyright (c) Microsoft Corporation.\n\n${MIT_BODY}`,
  },
  {
    name: '@types/react-dom',
    version: '19.3.0',
    license: 'MIT',
    copyright: 'Copyright (c) Microsoft Corporation.',
    url: 'https://github.com/DefinitelyTyped/DefinitelyTyped',
    category: 'build',
    licenseText: `MIT License\n\nCopyright (c) Microsoft Corporation.\n\n${MIT_BODY}`,
  },
];

/**
 * About & Open Source Licenses modal for public release compliance.
 */
export const AboutModal: React.FC = () => {
  const { isAboutModalOpen, setAboutModalOpen } = useCircuitStore();
  const [activeTab, setActiveTab] = useState<'guide' | 'about'>('guide');
  const [expandedLib, setExpandedLib] = useState<string | null>(null);

  if (!isAboutModalOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
          <div className="flex items-center gap-2.5">
            <BrandLogo size={40} className="shrink-0 shadow-xs rounded-lg" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Editto — 実験レポート用回路図・タイムチャート・真理値表エディタ
              </h2>
              <p className="text-[11px] text-slate-500">Version 1.0.0</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAboutModalOpen(false)}
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="px-5 pt-2.5 border-b border-slate-200 flex items-center gap-2 bg-white shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('guide')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === 'guide'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            使い方ガイド（図解）
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('about')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === 'about'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Scale className="w-3.5 h-3.5" />
            アプリ情報・ライセンス ({OSS_LICENSES.length})
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 text-xs space-y-4 bg-slate-50/40">
          {activeTab === 'guide' ? (
            <UsageGuideTab />
          ) : (
            <>
              <section className="space-y-1.5 bg-white border border-slate-200 rounded-lg p-3.5">
                <h3 className="font-bold text-slate-800 text-xs">アプリ概要</h3>
                <p className="text-slate-600 leading-relaxed">
                  <strong>Editto</strong> は、工業高校・高専・大学等での実験レポート作成に特化したWebベースの電子回路図・タイムチャート・真理値表エディタです。
                  20px = 5mm の物理スケール連動、英数字・日本語の個別フォント指定、新JIS／MIL回路図記号、DIP/SIPパッケージの内部等価回路作図、論理回路からの真理値表自動生成（FF含む）、タイムチャート作図、Word向けの無劣化ベクター（SVG）＋高解像度PNGコピー、複数ページ管理、および独自プロジェクトファイル（<code>.edit</code>）の保存・再編集に対応しています。
                </p>
              </section>

              <section className="bg-emerald-50/70 border border-emerald-200 rounded-lg p-3.5 space-y-1.5">
                <h3 className="font-bold text-emerald-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  JIS規格および回路図記号の権利に関する注記
                </h3>
                <p className="text-emerald-900/90 leading-relaxed">
                  本アプリの回路図記号は、新JIS（JIS C 0617 / IEC 60617）および一般的なディジタル論理記号（MIL記号）を参考に、独自にSVGパスとして描き起こしたオリジナルデータです。特定のCADソフトウェアや規格団体・企業等のロゴ・画像・シンボルデータは一切含まれていません。
                </p>
                <p className="text-emerald-900/90 leading-relaxed">
                  また、プリセットとして記載している一般的なIC型番（例: 74HC00, 74LS76, 74LS540, NE555 等）は、広く普及している標準的な論理機能・ピン配列を学習・レポート作成目的で参照したものであり、特定の半導体メーカーの公式資料・商標を代表するものではありません。
                </p>
              </section>

              <section className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-1.5">
                <h3 className="font-bold text-slate-800">フォントに関する注記</h3>
                <p className="text-slate-600 leading-relaxed">
                  本アプリで選択可能なフォント（Times New Roman, 游明朝, MS 明朝, 游ゴシック, MS ゴシック 等）は、<strong>利用者のPC環境にインストール済みのローカルフォントをCSS / SVGの <code>font-family</code> として参照する仕様</strong>です。本アプリ自体には商用フォントファイルは一切同梱・再配布していません。
                </p>
              </section>

              <section className="bg-amber-50/70 border border-amber-200 rounded-lg p-3.5 space-y-1.5">
                <h3 className="font-bold text-amber-900">免責事項（Disclaimer）</h3>
                <p className="text-amber-900/90 leading-relaxed">
                  本ツールで作成した回路図・真理値表・タイムチャートの正確性・電気的安全性・動作保証・規格適合性については、利用者自身の責任において確認するものとし、制作者は本ツールの利用または利用不能によって生じたいかなる直接的・間接的損害についても一切の責任を負いません。
                </p>
                <p className="text-amber-900/80 text-[11px] leading-relaxed pt-1 border-t border-amber-200/70">
                  ※ Microsoft、Microsoft Word は、米国 Microsoft Corporation の米国およびその他の国における登録商標または商標です。本ソフトウェアは個人による開発物であり、Microsoft Corporation とは関係ありません。
                </p>
              </section>

              {/* Open Source Licenses Section */}
              <section className="space-y-2.5 pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                    <Scale className="w-3.5 h-3.5 text-blue-600" />
                    オープンソースライセンス（Third-Party Licenses）
                  </h3>
                  <span className="text-[10px] text-slate-500">
                    全 {OSS_LICENSES.length} パッケージ
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  本アプリケーションは、以下のオープンソースソフトウェア（OSS）を利用して構築されています。各項目をクリックするとライセンス条文を確認できます。
                </p>

                <div className="space-y-2">
                  {OSS_LICENSES.map((lib) => {
                    const isOpen = expandedLib === lib.name;
                    return (
                      <div
                        key={lib.name}
                        className="border border-slate-200 rounded-lg overflow-hidden bg-white"
                      >
                        <button
                          type="button"
                          onClick={() => setExpandedLib(isOpen ? null : lib.name)}
                          className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50 transition-colors text-left"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-slate-800">
                                {lib.name}
                              </span>
                              <span className="text-[11px] text-slate-500 tabular-nums">
                                v{lib.version}
                              </span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-medium">
                                {lib.license}
                              </span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                                {lib.category === 'runtime' ? 'Runtime' : 'Build'}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                              {lib.copyright}
                            </p>
                          </div>
                          {isOpen ? (
                            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                        </button>

                        {isOpen && (
                          <div className="px-3.5 py-3 border-t border-slate-100 bg-slate-50">
                            <pre className="text-[10px] leading-relaxed text-slate-700 whitespace-pre-wrap font-mono overflow-x-auto">
                              {lib.licenseText}
                            </pre>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={() => setAboutModalOpen(false)}
            className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs"
          >
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
};
