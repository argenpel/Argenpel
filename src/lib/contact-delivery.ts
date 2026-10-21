import type { ContactInquiry } from "@/lib/contact";

type ContactDelivery = {
  send(message: {
    to: string;
    replyTo: string;
    inquiry: ContactInquiry;
  }): Promise<{ status: "sent" | "unavailable" }>;
};

// Connect the approved email provider here. Never acknowledge an unsent inquiry.
export const contactDelivery: ContactDelivery = {
  async send() {
    return { status: "unavailable" };
  },
};
