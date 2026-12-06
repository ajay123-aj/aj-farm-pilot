"use client";

import type { ReactNode } from "react";

export const KIT_MESSAGE =
  "Hi, I would like the AJ Farm Pilot M1 all-in-one kit for my farm.\nLights: \nPumps / motors: \nTank size (litres): \nVillage / district: ";

/**
 * "Contact our team" for the M1 kit: scrolls to the contact form and fills the message box
 * (if it is still empty) so the team knows what it is about. Without JavaScript it is a plain #contact link.
 */
export function AskKitButton({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <a
      href="#contact"
      className={className}
      onClick={() => {
        const box = document.getElementById("c-message") as HTMLTextAreaElement | null;
        if (box && !box.value.trim()) box.value = KIT_MESSAGE;
        // focus after the smooth scroll has started, so the form is in view
        setTimeout(() => document.getElementById("c-name")?.focus({ preventScroll: true }), 400);
      }}
    >
      {children}
    </a>
  );
}
