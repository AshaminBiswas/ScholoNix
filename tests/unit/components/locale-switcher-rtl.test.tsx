// @vitest-environment jsdom
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LocaleProvider, useLocale } from "@/components/i18n/locale-provider";
import { LocaleSwitcher } from "@/components/i18n/locale-switcher";

function Probe() {
  const { locale, dir, t } = useLocale();
  return (
    <div>
      <span data-testid="probe-locale">{locale}</span>
      <span data-testid="probe-dir">{dir}</span>
      <span data-testid="probe-label">{t("nav.transport")}</span>
    </div>
  );
}

describe("LocaleProvider & LocaleSwitcher (en/hi/ar + dir=rtl)", () => {
  it("switches between en, hi, and ar and toggles documentElement dir=rtl for Arabic", () => {
    render(
      <LocaleProvider>
        <LocaleSwitcher />
        <Probe />
      </LocaleProvider>,
    );

    expect(screen.getByTestId("probe-locale").textContent).toBe("en");
    expect(screen.getByTestId("probe-dir").textContent).toBe("ltr");
    expect(screen.getByTestId("probe-label").textContent).toBe("Transport & GPS");

    const select = screen.getByRole("combobox");
    fireEvent.change(select, { target: { value: "ar" } });

    expect(screen.getByTestId("probe-locale").textContent).toBe("ar");
    expect(screen.getByTestId("probe-dir").textContent).toBe("rtl");
    expect(document.documentElement.dir).toBe("rtl");
    expect(document.documentElement.lang).toBe("ar");
    expect(screen.getByTestId("probe-label").textContent).toBe("النقل وتتبع GPS");

    fireEvent.change(select, { target: { value: "hi" } });
    expect(screen.getByTestId("probe-dir").textContent).toBe("ltr");
    expect(document.documentElement.dir).toBe("ltr");
    expect(screen.getByTestId("probe-label").textContent).toBe("परिवहन और GPS");
  });
});
