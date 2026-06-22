export const cannedResponses = [
  {
    id: "greeting",
    title: "Greeting",
    body: "Hi {{customer_name}},\n\nThank you for reaching out to PulseDesk support. I'd be happy to help you with this.",
  },
  {
    id: "more-info",
    title: "Request More Info",
    body: "Could you please provide more details about the issue? Specifically:\n\n1. What steps did you take before the error occurred?\n2. What error message did you see?\n3. What browser/device are you using?",
  },
  {
    id: "resolved",
    title: "Issue Resolved",
    body: "I've resolved the issue on our end. Please try again and let me know if you're still experiencing any problems.\n\nIs there anything else I can help you with?",
  },
  {
    id: "escalation",
    title: "Escalation Notice",
    body: "I'm escalating this to our senior team for further investigation. They'll follow up with you within 24 hours.\n\nThank you for your patience.",
  },
  {
    id: "closing",
    title: "Closing Ticket",
    body: "Since we haven't heard back from you, I'm going to close this ticket. If you need further assistance, feel free to reply and it will reopen automatically.\n\nHave a great day!",
  },
] as const
