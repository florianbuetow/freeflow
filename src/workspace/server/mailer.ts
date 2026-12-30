import { randomBytes } from 'node:crypto'
import { chmod, mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import nodemailer, { type Transporter } from 'nodemailer'
import type { PortalPluginOptions } from './types.js'

export interface PortalMessage {
  to: string
  subject: string
  text: string
}

export class PortalMailer {
  private readonly from?: string
  private readonly spoolDirectory?: string
  private readonly smtpUrl?: string
  private transporter?: Transporter

  constructor(options: PortalPluginOptions) {
    this.from = options.mailFrom ?? process.env.FREEFLOW_MAIL_FROM
    this.spoolDirectory =
      options.mailSpoolDirectory ?? process.env.FREEFLOW_MAIL_SPOOL_DIR
    this.smtpUrl = options.smtpUrl ?? process.env.FREEFLOW_SMTP_URL
    if ((this.smtpUrl || this.spoolDirectory) && !this.from) {
      throw new Error(
        'FREEFLOW_MAIL_FROM is required when mail delivery is configured',
      )
    }
  }

  get available(): boolean {
    return Boolean(this.smtpUrl || this.spoolDirectory)
  }

  async send(message: PortalMessage): Promise<void> {
    if (!this.from) return
    if (this.smtpUrl) {
      this.transporter ??= nodemailer.createTransport(this.smtpUrl)
      await this.transporter.sendMail({ from: this.from, ...message })
      return
    }
    if (!this.spoolDirectory) return
    await mkdir(this.spoolDirectory, { recursive: true, mode: 0o700 })
    await chmod(this.spoolDirectory, 0o700)
    const path = resolve(
      this.spoolDirectory,
      `${Date.now()}-${randomBytes(8).toString('hex')}.json`,
    )
    await writeFile(path, JSON.stringify({ from: this.from, ...message }), {
      mode: 0o600,
      flag: 'wx',
    })
  }
}
