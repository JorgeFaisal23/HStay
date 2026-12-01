"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import {
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
import {
  BACKGROUND_DEFAULT,
  BACKGROUND_STORAGE_KEY,
  BACKGROUNDS,
  backgroundLabel,
  isBackground,
  type Background,
} from "@/lib/background";

const EVENT = "background-change";

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}

function readBackground(): Background {
  const value = document.documentElement.dataset.bg;
  return isBackground(value) ? value : BACKGROUND_DEFAULT;
}

function setBackground(value: Background) {
  document.documentElement.dataset.bg = value;
  try {
    localStorage.setItem(BACKGROUND_STORAGE_KEY, value);
  } catch {
    // Sin almacenamiento (navegación privada): el cambio dura esta visita.
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Muestra del fondo: el color real (de globals.css) en el tema actual. */
function Swatch({ value }: { value: Background }) {
  return (
    <span
      aria-hidden
      data-bg-swatch={value}
      className="bg-swatch size-4 shrink-0 rounded-full"
    />
  );
}

const AURORA = BACKGROUNDS.filter((b) => b.kind === "aurora");
const PLAIN = BACKGROUNDS.filter((b) => b.kind === "plain");

/**
 * Selector de fondo para los menús de usuario (DESIGN.md §16). Va dentro de
 * un DropdownMenuContent, como submenú para no alargar el menú principal.
 */
export function BackgroundMenuGroup() {
  const value = useSyncExternalStore(
    subscribe,
    readBackground,
    () => BACKGROUND_DEFAULT,
  );
  const { resolvedTheme } = useTheme();
  const dark = resolvedTheme !== "light";
  const current = BACKGROUNDS.find((b) => b.value === value);
  const currentText =
    current?.kind === "aurora"
      ? `Aurora ${backgroundLabel(value, dark).toLowerCase()}`
      : backgroundLabel(value, dark);

  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <Swatch value={value} />
        Fondo
        <span className="text-muted-foreground ml-auto text-xs">
          {currentText}
        </span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="min-w-44">
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={(next) => {
            if (isBackground(next)) setBackground(next);
          }}
        >
          <DropdownMenuGroup>
            <DropdownMenuLabel className="text-muted-foreground text-xs font-normal">
              Aurora
            </DropdownMenuLabel>
            {AURORA.map((option) => (
              <DropdownMenuRadioItem
                key={option.value}
                value={option.value}
                closeOnClick={false}
              >
                <Swatch value={option.value} />
                {backgroundLabel(option.value, dark)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuLabel className="text-muted-foreground text-xs font-normal">
              Color liso
            </DropdownMenuLabel>
            {PLAIN.map((option) => (
              <DropdownMenuRadioItem
                key={option.value}
                value={option.value}
                closeOnClick={false}
              >
                <Swatch value={option.value} />
                {backgroundLabel(option.value, dark)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuRadioGroup>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
