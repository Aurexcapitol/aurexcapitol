import { describe, expect, it } from "vitest";
import { telegramChannel, toSupportContacts, whatsappChannel } from "./contact-links";

describe("whatsappChannel", () => {
  it("shows a wa.me number as an international number", () => {
    expect(whatsappChannel("https://wa.me/2348012345678")).toEqual({
      url: "https://wa.me/2348012345678",
      label: "+2348012345678",
    });
  });

  it("reads the phone from api.whatsapp.com links", () => {
    expect(whatsappChannel("https://api.whatsapp.com/send?phone=447700900123")?.label).toBe(
      "+447700900123",
    );
  });

  it("labels group invites", () => {
    expect(whatsappChannel("https://chat.whatsapp.com/AbCdEf")?.label).toBe("Join our chat");
  });

  it("refuses anything that is not an https WhatsApp link", () => {
    expect(whatsappChannel("http://wa.me/123456789")).toBeNull();
    expect(whatsappChannel("https://evil.example/wa.me")).toBeNull();
    expect(whatsappChannel("javascript:alert(1)")).toBeNull();
    expect(whatsappChannel(null)).toBeNull();
  });
});

describe("telegramChannel", () => {
  it("shows a username as a handle", () => {
    expect(telegramChannel("https://t.me/aurex_support")?.label).toBe("@aurex_support");
  });

  it("shows a phone link as the number", () => {
    expect(telegramChannel("https://t.me/+447700900123")?.label).toBe("+447700900123");
  });

  it("refuses other hosts", () => {
    expect(telegramChannel("https://t.me.evil.example/x")).toBeNull();
    expect(telegramChannel("")).toBeNull();
  });
});

describe("toSupportContacts", () => {
  it("keeps each channel independent", () => {
    expect(toSupportContacts(null, "https://t.me/aurex_support")).toEqual({
      whatsapp: null,
      telegram: { url: "https://t.me/aurex_support", label: "@aurex_support" },
    });
  });
});
