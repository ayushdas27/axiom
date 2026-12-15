"use client";

import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";

export interface MathFieldHandle {
  insertLatex: (latex: string) => void;
  focus: () => void;
  clear: () => void;
}

interface MathFieldInputProps {
  value: string;
  onChange: (latex: string) => void;
  onSubmit?: () => void;
  placeholder?: string;
  ariaLabel?: string;
}

interface MathfieldElementLike extends HTMLElement {
  value: string;
  executeCommand: (command: string | [string, ...unknown[]]) => boolean;
  insert: (s: string, options?: { focus?: boolean }) => boolean;
}

export const MathFieldInput = forwardRef<MathFieldHandle, MathFieldInputProps>(
  ({ value, onChange, onSubmit, placeholder = "Enter expression...", ariaLabel = "Mathematical expression input" }, ref) => {
    const hostRef = useRef<HTMLDivElement | null>(null);
    const mfRef = useRef<MathfieldElementLike | null>(null);
    const onChangeRef = useRef(onChange);
    const onSubmitRef = useRef(onSubmit);
    onChangeRef.current = onChange;
    onSubmitRef.current = onSubmit;

    useImperativeHandle(ref, () => ({
      insertLatex: (latex: string) => {
        const mf = mfRef.current;
        if (!mf) return;
        mf.focus();
        mf.insert(latex, { focus: true });
      },
      focus: () => {
        mfRef.current?.focus();
      },
      clear: () => {
        const mf = mfRef.current;
        if (!mf) return;
        mf.value = "";
        onChangeRef.current("");
        mf.focus();
      },
    }));

    useEffect(() => {
      let mounted = true;

      const init = async () => {
        const mathlive = await import("mathlive");
        if (!mounted || !hostRef.current) return;

        const MathfieldElement = mathlive.MathfieldElement;
        MathfieldElement.fontsDirectory = "/mathlive-fonts";
        MathfieldElement.soundsDirectory = null;

        // Avoid duplicating if already created
        if (mfRef.current) return;

        const mf = document.createElement("math-field") as MathfieldElementLike;
        mf.setAttribute("aria-label", ariaLabel);
        mf.setAttribute("math-virtual-keyboard-policy", "manual");
        if (placeholder) {
          mf.setAttribute("placeholder", placeholder);
        }
        mf.value = value;

        mf.addEventListener("input", () => {
          onChangeRef.current(mf.value);
        });

        mf.addEventListener("keydown", (e: KeyboardEvent) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            onSubmitRef.current?.();
          }
        });

        hostRef.current.innerHTML = "";
        hostRef.current.appendChild(mf);
        mfRef.current = mf;
      };

      init();

      return () => {
        mounted = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Sync external value changes (e.g. presets or clear)
    useEffect(() => {
      const mf = mfRef.current;
      if (mf && mf.value !== value) {
        mf.value = value;
      }
    }, [value]);

    return (
      <div
        ref={hostRef}
        className="w-full min-h-[2.25rem] flex items-center"
      />
    );
  }
);

MathFieldInput.displayName = "MathFieldInput";
