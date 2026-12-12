import React from 'react';
import { ptToSvgPx } from '../../constants/grid';
import type { CircuitComponent } from '../../types/circuit';
import { buildSvgFontFamily, type FontSettings } from '../../types/settings';
import {
  DiodeSymbol,
  LEDSymbol,
  OpAmpSymbol,
  SwitchSPDTSymbol,
  SwitchSPSTSymbol,
  TransistorSymbol,
  ZenerDiodeSymbol,
} from './ActiveSymbols';
import { CustomICBlock } from './CustomICBlock';
import { TextLabelSymbol } from './FormattedSvgText';
import { ICInternalFrame, ICTerminalSymbol } from './ICInternalFrame';
import { FlipFlopSymbol, LogicGateSymbol } from './LogicSymbols';
import {
  CapacitorSymbol,
  InductorSymbol,
  PolarizedCapacitorSymbol,
  PotentiometerSymbol,
  ResistorSymbol,
  VariableCapacitorSymbol,
  VariableResistorSymbol,
} from './PassiveSymbols';
import { resolveFFConfig } from '../../utils/geometry';
import {
  ACSourceSymbol,
  DCSourceSymbol,
  GNDSlashSymbol,
  GNDSymbol,
  MeterSymbol,
  NodeDotSymbol,
  OscProbeSymbol,
  PowerPortSymbol,
} from './SourceSymbols';

interface SymbolRendererProps {
  component: CircuitComponent;
  fontSettings: FontSettings;
}

/**
 * Pure router component that dispatches a CircuitComponent to its corresponding
 * SVG symbol with inline styling and physical font scale.
 */
export const SymbolRenderer: React.FC<SymbolRendererProps> = ({
  component,
  fontSettings,
}) => {
  const fontFamily = buildSvgFontFamily(fontSettings);
  const fontSizePx = ptToSvgPx(fontSettings.fontSizePt);

  const commonProps = {
    rotation: component.rotation,
    label: component.label,
    value: component.value,
    showLabel: component.showLabel ?? true,
    showValue: component.showValue ?? true,
    fontFamily,
    fontSizePx,
  };

  switch (component.type) {
    // Sources & Reference
    case 'dc_source':
      return <DCSourceSymbol {...commonProps} />;
    case 'ac_source':
      return <ACSourceSymbol {...commonProps} />;
    case 'gnd':
      return <GNDSymbol {...commonProps} />;
    case 'gnd_slash':
      return <GNDSlashSymbol {...commonProps} />;
    case 'node_dot':
      return <NodeDotSymbol {...commonProps} />;

    // Passive & Semiconductor
    case 'resistor':
      return <ResistorSymbol {...commonProps} />;
    case 'resistor_variable':
      return <VariableResistorSymbol {...commonProps} />;
    case 'potentiometer':
      return <PotentiometerSymbol {...commonProps} />;
    case 'capacitor':
      return <CapacitorSymbol {...commonProps} />;
    case 'capacitor_polarized':
      return (
        <PolarizedCapacitorSymbol
          {...commonProps}
          polarizedStyle={component.polarizedStyle ?? 'standard'}
        />
      );
    case 'capacitor_variable':
      return <VariableCapacitorSymbol {...commonProps} />;
    case 'inductor':
      return <InductorSymbol {...commonProps} />;
    case 'diode':
      return <DiodeSymbol {...commonProps} />;
    case 'zener_diode':
      return <ZenerDiodeSymbol {...commonProps} />;
    case 'led':
      return <LEDSymbol {...commonProps} />;
    case 'switch_spst':
      return <SwitchSPSTSymbol {...commonProps} />;
    case 'switch_spdt':
      return <SwitchSPDTSymbol {...commonProps} />;

    // Instruments & Power Ports
    case 'voltmeter':
      return (
        <MeterSymbol
          {...commonProps}
          meterKind="V"
          meterMode={component.meterMode ?? 'none'}
        />
      );
    case 'ammeter':
      return (
        <MeterSymbol
          {...commonProps}
          meterKind="A"
          meterMode={component.meterMode ?? 'none'}
        />
      );
    case 'osc_probe':
      return <OscProbeSymbol {...commonProps} />;
    case 'power_port':
      return <PowerPortSymbol {...commonProps} />;

    // Transistors (with toggleable outer circle)
    case 'transistor_npn':
      return (
        <TransistorSymbol
          {...commonProps}
          variant="npn"
          showCircle={component.showCircle ?? true}
        />
      );
    case 'transistor_pnp':
      return (
        <TransistorSymbol
          {...commonProps}
          variant="pnp"
          showCircle={component.showCircle ?? true}
        />
      );
    case 'phototransistor':
      return (
        <TransistorSymbol
          {...commonProps}
          variant="photo"
          showCircle={component.showCircle ?? true}
        />
      );
    case 'opamp':
      return (
        <OpAmpSymbol
          {...commonProps}
          showPowerPins={component.showPowerPins ?? false}
        />
      );

    // Logic Gates (MIL) & Flip-Flops
    case 'logic_and_mil':
      return (
        <LogicGateSymbol
          {...commonProps}
          kind="and"
          style="mil"
          inputCount={component.inputCount ?? 2}
        />
      );
    case 'logic_or_mil':
      return (
        <LogicGateSymbol
          {...commonProps}
          kind="or"
          style="mil"
          inputCount={component.inputCount ?? 2}
        />
      );
    case 'logic_not_mil':
      return <LogicGateSymbol {...commonProps} kind="not" style="mil" />;
    case 'logic_nand_mil':
      return (
        <LogicGateSymbol
          {...commonProps}
          kind="nand"
          style="mil"
          inputCount={component.inputCount ?? 2}
        />
      );
    case 'logic_nor_mil':
      return (
        <LogicGateSymbol
          {...commonProps}
          kind="nor"
          style="mil"
          inputCount={component.inputCount ?? 2}
        />
      );
    case 'logic_xor_mil':
      return <LogicGateSymbol {...commonProps} kind="xor" style="mil" />;
    case 'logic_schmitt_not':
      return <LogicGateSymbol {...commonProps} kind="schmitt_not" style="mil" />;
    case 'logic_neg_and':
      return (
        <LogicGateSymbol
          {...commonProps}
          kind="neg_and"
          style="mil"
          inputCount={component.inputCount ?? 2}
        />
      );
    case 'ff_rs':
      return (
        <FlipFlopSymbol
          {...commonProps}
          ffKind="rs"
          ffConfig={resolveFFConfig(component)}
          pinSuffix={component.pinSuffix}
        />
      );
    case 'ff_d':
      return (
        <FlipFlopSymbol
          {...commonProps}
          ffKind="d"
          ffConfig={resolveFFConfig(component)}
          pinSuffix={component.pinSuffix}
        />
      );
    case 'ff_t':
      return (
        <FlipFlopSymbol
          {...commonProps}
          ffKind="t"
          ffConfig={resolveFFConfig(component)}
          pinSuffix={component.pinSuffix}
        />
      );
    case 'jk_ff_std':
    case 'jk_ff':
      return (
        <FlipFlopSymbol
          {...commonProps}
          ffKind="jk"
          ffConfig={resolveFFConfig(component)}
          pinSuffix={component.pinSuffix}
        />
      );

    // Logic Gates (New JIS)
    case 'logic_and_jis':
      return (
        <LogicGateSymbol
          {...commonProps}
          kind="and"
          style="jis"
          inputCount={component.inputCount ?? 2}
        />
      );
    case 'logic_or_jis':
      return (
        <LogicGateSymbol
          {...commonProps}
          kind="or"
          style="jis"
          inputCount={component.inputCount ?? 2}
        />
      );
    case 'logic_not_jis':
      return <LogicGateSymbol {...commonProps} kind="not" style="jis" />;
    case 'logic_nand_jis':
      return (
        <LogicGateSymbol
          {...commonProps}
          kind="nand"
          style="jis"
          inputCount={component.inputCount ?? 2}
        />
      );
    case 'logic_nor_jis':
      return (
        <LogicGateSymbol
          {...commonProps}
          kind="nor"
          style="jis"
          inputCount={component.inputCount ?? 2}
        />
      );
    case 'logic_xor_jis':
      return <LogicGateSymbol {...commonProps} kind="xor" style="jis" />;

    // Custom DIP IC
    case 'custom_ic':
      if (!component.customICData) return null;
      return <CustomICBlock template={component.customICData} {...commonProps} />;

    // IC Internal Equivalent Circuit Frame
    case 'ic_frame':
      return (
        <ICInternalFrame
          frameData={
            component.frameData ?? { width: 240, height: 160, lineStyle: 'dashed' }
          }
          label={component.label}
          value={component.value}
          showLabel={component.showLabel}
          showValue={component.showValue}
          fontFamily={fontFamily}
          fontSizePx={fontSizePx}
        />
      );

    // IC External Terminal (○)
    case 'ic_terminal':
      return (
        <ICTerminalSymbol
          label={component.label}
          value={component.value}
          showLabel={component.showLabel}
          showValue={component.showValue}
          fontFamily={fontFamily}
          fontSizePx={fontSizePx}
        />
      );

    // Standalone Text Label
    case 'text_label':
      return (
        <TextLabelSymbol
          rotation={component.rotation}
          label={component.label}
          fontFamily={fontFamily}
          fontSizePx={fontSizePx}
          overline={component.overline}
          italic={component.italic}
        />
      );
  }
};
