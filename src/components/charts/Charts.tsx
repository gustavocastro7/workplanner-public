"use client";

import { useEffect, useRef } from "react";

// This is a wrapper around the charts.js from the taste-skill
// The actual charts.js should be loaded as a script

declare global {
  interface Window {
    Charts: any;
  }
}

interface LineChartProps {
  data: {
    labels: string[];
    series: { name: string; values: (number | null)[]; colour?: string }[];
  };
  options?: {
    height?: number;
    format?: (v: number) => string;
    tickFormat?: (v: number) => string;
    fill?: boolean;
    min?: number;
    max?: number;
    step?: boolean;
    annotations?: { at: number; label: string; short?: string; colour?: string }[];
    reference?: { value: number; label: string; at?: "left" | "right" }[];
    today?: number;
    todayLabel?: string;
    endLabel?: boolean;
    yTicks?: number[];
    xAt?: number[];
    legend?: string | HTMLElement;
  };
  className?: string;
}

export function LineChart({ data, options = {}, className = "" }: LineChartProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current || !window.Charts) return;
    const cleanup = window.Charts.line(ref.current, {
      labels: data.labels,
      series: data.series,
      ...options,
    });
    return () => {
      // charts.js doesn't expose cleanup, but we can clear the element
      if (ref.current) ref.current.innerHTML = "";
    };
  }, [data, options]);

  return <div ref={ref} className={className} style={{ minWidth: 0 }} />;
}

interface BarChartProps {
  data: {
    labels: string[];
    values: number[];
  };
  options?: {
    height?: number;
    format?: (v: number) => string;
    tickFormat?: (v: number) => string;
    highlight?: number | number[];
    dim?: number[];
    colour?: string;
    mutedColour?: string;
    annotations?: { at: number; label: string; short?: string; colour?: string }[];
    reference?: { value: number; label: string; at?: "left" | "right" }[];
    xAt?: number[];
    legend?: string | HTMLElement;
  };
  className?: string;
}

export function BarChart({ data, options = {}, className = "" }: BarChartProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current || !window.Charts) return;
    window.Charts.bars(ref.current, {
      labels: data.labels,
      values: data.values,
      ...options,
    });
    return () => {
      if (ref.current) ref.current.innerHTML = "";
    };
  }, [data, options]);

  return <div ref={ref} className={className} style={{ minWidth: 0 }} />;
}

interface DivergingChartProps {
  data: {
    labels: string[];
    up: number[];
    down: number[];
  };
  options?: {
    height?: number;
    above?: string;
    below?: string;
    format?: (v: number) => string;
    tickFormat?: (v: number) => string;
    mark?: number[];
    markLabel?: string;
    markSide?: "above" | "below" | "both";
    partial?: number;
    annotations?: { at: number; label: string; short?: string; colour?: string }[];
    reference?: { value: number; label: string; at?: "left" | "right" }[];
    xAt?: number[];
    legend?: string | HTMLElement;
  };
  className?: string;
}

export function DivergingChart({ data, options = {}, className = "" }: DivergingChartProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current || !window.Charts) return;
    window.Charts.diverging(ref.current, {
      labels: data.labels,
      up: data.up,
      down: data.down,
      ...options,
    });
    return () => {
      if (ref.current) ref.current.innerHTML = "";
    };
  }, [data, options]);

  return <div ref={ref} className={className} style={{ minWidth: 0 }} />;
}

interface RingChartProps {
  value: number;
  label: string;
  sub?: string;
  size?: number;
  stroke?: number;
  colour?: string;
  className?: string;
}

export function RingChart({ value, label, sub, size = 132, stroke = 8, colour, className = "" }: RingChartProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current || !window.Charts) return;
    window.Charts.ring(ref.current, { value, label, sub, size, stroke, colour });
    return () => {
      if (ref.current) ref.current.innerHTML = "";
    };
  }, [value, label, sub, size, stroke, colour]);

  return <div ref={ref} className={className} style={{ display: "inline-flex" }} />;
}

interface BarListChartProps {
  rows: { label: string; value: number }[];
  options?: {
    format?: (v: number) => string;
    colour?: string;
    thin?: boolean;
  };
  className?: string;
}

export function BarListChart({ rows, options = {}, className = "" }: BarListChartProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current || !window.Charts) return;
    window.Charts.barList(ref.current, rows, options);
    return () => {
      if (ref.current) ref.current.innerHTML = "";
    };
  }, [rows, options]);

  return <div ref={ref} className={className} />;
}

interface PlanChartProps {
  rows: { label: string; planned: number; spent: number; committed?: number }[];
  options?: {
    format?: (v: number) => string;
    scale?: "row" | "plan";
    note?: (r: { planned: number; spent: number; committed?: number }) => string;
  };
  className?: string;
}

export function PlanChart({ rows, options = {}, className = "" }: PlanChartProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current || !window.Charts) return;
    window.Charts.plan(ref.current, rows, options);
    return () => {
      if (ref.current) ref.current.innerHTML = "";
    };
  }, [rows, options]);

  return <div ref={ref} className={className} />;
}

interface BulletChartProps {
  rows: { label: string; value: number; target: number; tolerance?: number }[];
  options?: {
    format?: (v: number) => string;
    max?: number;
  };
  className?: string;
}

export function BulletChart({ rows, options = {}, className = "" }: BulletChartProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current || !window.Charts) return;
    window.Charts.bullet(ref.current, rows, options);
    return () => {
      if (ref.current) ref.current.innerHTML = "";
    };
  }, [rows, options]);

  return <div ref={ref} className={className} />;
}

interface TimelineChartProps {
  rows: {
    label: string;
    sub?: string;
    group?: string;
    bars: { from: number; to: number; kind: string; label?: string; code?: string; note?: string }[];
  }[];
  kinds: Record<string, { label: string; mark: "fill" | "hatch" | "step" | "outline" | "hue"; code?: string; tone?: "negative"; dash?: boolean; colour?: string }>;
  options?: {
    days?: string[];
    weekends?: number[];
    today?: number;
    holidays?: { day: number; label: string }[];
    labelWidth?: number;
    rowHeight?: number;
    barHeight?: number;
    onSelect?: (bar: any, row: any) => void;
    legend?: string | HTMLElement;
    extras?: boolean;
  };
  className?: string;
}

export function TimelineChart({ rows, kinds, options = {}, className = "" }: TimelineChartProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current || !window.Charts) return;
    window.Charts.timeline(ref.current, rows, kinds, options);
    return () => {
      if (ref.current) ref.current.innerHTML = "";
    };
  }, [rows, kinds, options]);

  return <div ref={ref} className={className} style={{ minWidth: 0 }} />;
}

interface MatrixChartProps {
  rows: { label: string; sub?: string; values: (number | null)[]; titles?: string[] }[];
  options?: {
    cols?: string[];
    comfort?: number;
    today?: number;
    legend?: string | HTMLElement;
  };
  className?: string;
}

export function MatrixChart({ rows, options = {}, className = "" }: MatrixChartProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current || !window.Charts) return;
    window.Charts.matrix(ref.current, rows, options);
    return () => {
      if (ref.current) ref.current.innerHTML = "";
    };
  }, [rows, options]);

  return <div ref={ref} className={className} style={{ minWidth: 0 }} />;
}

interface TimeStripChartProps {
  rows: { label: string; sub?: string; segments: { start: number; end: number; colour?: string }[] }[];
  options?: {
    open?: string;
    close?: string;
    compareLabel?: string;
    legend?: string | HTMLElement;
  };
  className?: string;
}

export function TimeStripChart({ rows, options = {}, className = "" }: TimeStripChartProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current || !window.Charts) return;
    window.Charts.timeStrip(ref.current, rows, options);
    return () => {
      if (ref.current) ref.current.innerHTML = "";
    };
  }, [rows, options]);

  return <div ref={ref} className={className} style={{ minWidth: 0 }} />;
}

// Formatters
export const ChartsFmt = {
  int: (v: number) => new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }).format(v),
  dec: (d: number) => (v: number) => new Intl.NumberFormat("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d }).format(v),
  pct: (d = 1) => (v: number) => new Intl.NumberFormat("pt-BR", { style: "percent", minimumFractionDigits: d, maximumFractionDigits: d }).format(v),
  money: (cur = "BRL", d = 2) => (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: cur, minimumFractionDigits: d, maximumFractionDigits: d }).format(v),
  compact: (v: number) => new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 }).format(v),
  signed: (f = (v: number) => new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }).format(v)) => (v: number) => (v > 0 ? "+" : v < 0 ? "−" : "") + f(Math.abs(v)),
};