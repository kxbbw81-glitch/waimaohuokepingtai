import nodemailer from "nodemailer";

function createTransport(mailbox) {
  return nodemailer.createTransport({
    host: mailbox.smtp_host,
    port: Number(mailbox.smtp_port),
    secure: Boolean(mailbox.smtp_secure),
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 30000,
    auth: mailbox.smtp_user || mailbox.smtp_pass
      ? {
          user: mailbox.smtp_user || mailbox.email,
          pass: mailbox.smtp_pass || ""
        }
      : undefined
  });
}

export const smtpClient = {
  async verify(mailbox) {
    const transport = createTransport(mailbox);
    await transport.verify();
    return true;
  },

  async send(mailbox, draft, customer) {
    const transport = createTransport(mailbox);
    const result = await transport.sendMail({
      from: mailbox.sender_name ? `"${mailbox.sender_name}" <${mailbox.email}>` : mailbox.email,
      to: customer.contact_email,
      subject: draft.subject,
      text: draft.body
    });
    return {
      messageId: result.messageId || `smtp-${Date.now()}`,
      accepted: result.accepted || [],
      rejected: result.rejected || []
    };
  }
};
