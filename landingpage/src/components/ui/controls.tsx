// Solid UI (Nova) controls, with local styles for the type specimen.
import * as Toggle from "@ui-sdk/solid/switch";
import * as Range from "@ui-sdk/solid/slider";
import type { ComponentProps } from "@solidjs/web";
export { Tabs, TabsList, TabsTab as TabsTrigger, TabsPanel as TabsContent } from "@ui-sdk/solid/tabs";

export function Switch(props: {
  label: string;
  hint: string;
  value: boolean;
  change: (value: boolean) => void;
}) {
  return (
    <label title={props.hint} class="inline-flex items-center gap-2 cursor-pointer">
      <Toggle.Switch
        class="toggle"
        aria-label={props.label}
        checked={props.value}
        onCheckedChange={props.change}
      >
        <Toggle.SwitchThumb />
      </Toggle.Switch>
      {props.label}
    </label>
  );
}

export function NativeSelect(props: ComponentProps<"select">) {
  return (
    <div data-slot="native-select-wrapper" class="relative">
      <select data-slot="native-select" {...props} />
      <svg
        aria-hidden="true"
        width="14"
        height="14"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        class="absolute top-1/2 right-3 -translate-y-1/2 pointer-events-none"
      >
        <path d="m3 6 5 5 5-5" />
      </svg>
    </div>
  );
}

export function SizeControl(props: { value: number; change: (size: number) => void }) {
  return (
    <Range.Slider
      class="size-control"
      min={10}
      max={26}
      step={1}
      value={props.value}
      onValueChange={(value) => props.change(Number(value))}
    >
      <Range.SliderControl class="rail">
        <Range.SliderTrack class="track">
          <Range.SliderIndicator class="fill" />
          <Range.SliderThumb aria-label="Font size" class="knob" />
        </Range.SliderTrack>
      </Range.SliderControl>
      <output>{props.value}px</output>
    </Range.Slider>
  );
}
