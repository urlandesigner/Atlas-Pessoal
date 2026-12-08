"use client"

import { useEffect, useRef, useState } from "react"
import { AlertCircle, Check, Printer } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import {
  applyTemplateToForm,
  buildDomainIncludedLabel,
  buildHostingIncludedLabel,
  DOMAIN_ADDON_PRICE,
  EMPTY_PROPOSAL_FORM,
  getActiveProposalTemplateId,
  getDefaultProposalDate,
  getProposalFormIssues,
  getProposalAddonOptions,
  getProposalAddonTotal,
  getProposalDevelopmentTotal,
  getProposalValidUntil,
  hasProposalDomain,
  hasProposalHosting,
  HOSTING_ADDON_PRICE,
  PARTNERSHIP_PAYMENT_METHOD,
  PROPOSAL_STATUS_LABEL,
  PROPOSAL_STATUS_OPTIONS,
  PROPOSAL_TEMPLATES,
  resolveProposalPartnership,
  type EntryMode,
  type ProposalForm,
  type ProposalStatus,
} from "@/lib/proposals/store"

import { AddonToggle, EditableList, Field, FirstYearFreeOption, FormSection, ScopeEditor } from "./editor-parts"
import { DOMAIN_ADDON_EXPLANATION, HOSTING_ADDON_EXPLANATION, PROPOSAL_ADDON_INTRO } from "./addon-copy"
import { printProposal } from "./print"
import { ProposalPreview } from "./preview"
import { getRemainingValue, money, parseNumber } from "./utils"
import { cn } from "@/lib/utils"

function withFreshDates(form: ProposalForm, mode: "create" | "edit"): ProposalForm {
  // EMPTY_PROPOSAL_FORM é calculado no carregamento do módulo; numa aba aberta há dias a data ficaria velha.
  if (mode !== "create") return form
  const proposalDate = getDefaultProposalDate()
  return { ...form, proposalDate, validUntil: getProposalValidUntil(proposalDate) }
}

export function ProposalEditor({
  open,
  mode,
  initialForm,
  clients,
  onClose,
  onSubmit,
}: {
  open: boolean
  mode: "create" | "edit"
  initialForm: ProposalForm
  clients: { id: string; name: string }[]
  onClose: () => void
  onSubmit: (form: ProposalForm) => void
}) {
  const [form, setForm] = useState<ProposalForm>(() => withFreshDates(initialForm, mode))
  const baselineRef = useRef<string>(JSON.stringify(form))

  // Reinicia o rascunho só quando o editor abre. O pai recria initialForm a cada render,
  // então depender dele apagaria o que está sendo digitado a cada atualização da lista.
  useEffect(() => {
    if (!open) return
    const fresh = withFreshDates(initialForm, mode)
    baselineRef.current = JSON.stringify(fresh)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setForm(fresh)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const includeDomain = hasProposalDomain(form.included)
  const includeHosting = hasProposalHosting(form.included)
  const addonOptions = getProposalAddonOptions(form)
  const partnership = resolveProposalPartnership(
    form.isPartnership,
    parseNumber(form.totalValue),
    form.included,
    addonOptions
  )
  const addonTotal = getProposalAddonTotal(form.included, addonOptions)
  const developmentTotal = getProposalDevelopmentTotal(false, parseNumber(form.totalValue), form.included, addonOptions)
  const activeTemplateId = getActiveProposalTemplateId(form)
  const issues = getProposalFormIssues(form)
  const linkedClient = form.clientId ? clients.find((client) => client.id === form.clientId) : null

  function set<K extends keyof ProposalForm>(field: K, value: ProposalForm[K]) {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  function syncInvestmentTotal(prev: ProposalForm, included: string[]): string {
    const options = getProposalAddonOptions({ ...prev, included })
    const addonTotal = getProposalAddonTotal(included, options)
    if (prev.isPartnership) return String(addonTotal)
    const development = getProposalDevelopmentTotal(false, parseNumber(prev.totalValue), prev.included, options)
    return String(development + addonTotal)
  }

  function togglePartnership(checked: boolean) {
    setForm((prev) => {
      const addonTotal = getProposalAddonTotal(prev.included, getProposalAddonOptions(prev))
      if (!checked) {
        return {
          ...prev,
          isPartnership: false,
          totalValue: syncInvestmentTotal({ ...prev, isPartnership: false }, prev.included),
          paymentMethod:
            prev.paymentMethod === PARTNERSHIP_PAYMENT_METHOD
              ? EMPTY_PROPOSAL_FORM.paymentMethod
              : prev.paymentMethod || EMPTY_PROPOSAL_FORM.paymentMethod,
        }
      }
      return {
        ...prev,
        isPartnership: true,
        totalValue: String(addonTotal),
        entryValue: addonTotal > 0 ? prev.entryValue : "0",
        paymentMethod: PARTNERSHIP_PAYMENT_METHOD,
      }
    })
  }

  function toggleDomain(checked: boolean) {
    setForm((prev) => {
      const domainFirstYearFree = checked ? prev.domainFirstYearFree : false
      const included = checked
        ? [...prev.included.filter((i) => !/(domínio|dominio)/i.test(i)), buildDomainIncludedLabel(domainFirstYearFree)]
        : prev.included.filter((i) => !/(domínio|dominio)/i.test(i))
      const next = {
        ...prev,
        domainFirstYearFree,
        included,
        notIncluded: checked
          ? prev.notIncluded.filter((i) => !/(domínio|dominio)/i.test(i))
          : [...prev.notIncluded.filter((i) => !/(domínio|dominio)/i.test(i)), "Domínio"],
      }
      return { ...next, totalValue: syncInvestmentTotal(next, included) }
    })
  }

  function toggleHosting(checked: boolean) {
    setForm((prev) => {
      const hostingFirstYearFree = checked ? prev.hostingFirstYearFree : false
      const included = checked
        ? [...prev.included.filter((i) => !/hospedagem/i.test(i)), buildHostingIncludedLabel(hostingFirstYearFree)]
        : prev.included.filter((i) => !/hospedagem/i.test(i))
      const next = {
        ...prev,
        hostingFirstYearFree,
        included,
        notIncluded: checked
          ? prev.notIncluded.filter((i) => !/hospedagem/i.test(i))
          : [...prev.notIncluded.filter((i) => !/hospedagem/i.test(i)), "Hospedagem"],
      }
      return { ...next, totalValue: syncInvestmentTotal(next, included) }
    })
  }

  function toggleDomainFirstYearFree(checked: boolean) {
    setForm((prev) => {
      if (!hasProposalDomain(prev.included)) return prev
      const included = prev.included.map((item) =>
        /(domínio|dominio)/i.test(item) ? buildDomainIncludedLabel(checked) : item
      )
      const next = { ...prev, domainFirstYearFree: checked, included }
      return { ...next, totalValue: syncInvestmentTotal(next, included) }
    })
  }

  function toggleHostingFirstYearFree(checked: boolean) {
    setForm((prev) => {
      if (!hasProposalHosting(prev.included)) return prev
      const included = prev.included.map((item) =>
        /hospedagem/i.test(item) ? buildHostingIncludedLabel(checked) : item
      )
      const next = { ...prev, hostingFirstYearFree: checked, included }
      return { ...next, totalValue: syncInvestmentTotal(next, included) }
    })
  }

  function handleIncludedChange(items: string[]) {
    setForm((prev) => ({
      ...prev,
      included: items,
      totalValue: syncInvestmentTotal(prev, items),
    }))
  }

  function handleClientNameChange(clientName: string) {
    const normalized = clientName.trim().toLowerCase()
    const match = normalized ? clients.find((client) => client.name.trim().toLowerCase() === normalized) : null
    setForm((prev) => ({ ...prev, clientName, clientId: match?.id ?? "" }))
  }

  function handleDevelopmentChange(value: string) {
    setForm((prev) => {
      const options = getProposalAddonOptions(prev)
      const addons = getProposalAddonTotal(prev.included, options)
      if (value.trim() === "") return { ...prev, totalValue: addons > 0 ? String(addons) : "" }
      return { ...prev, totalValue: String(Math.max(parseNumber(value), 0) + addons) }
    })
  }

  function handleApplyTemplate(templateId: string) {
    const template = PROPOSAL_TEMPLATES.find((item) => item.id === templateId)
    if (!template) return
    const hasContent = Boolean(form.objective.trim() || form.scope.length || form.notes.trim())
    if (hasContent && activeTemplateId !== template.id) {
      const ok = window.confirm(
        `Aplicar o template “${template.name}”? Objetivo, escopo, prazo, valor e itens inclusos serão substituídos.`
      )
      if (!ok) return
    }
    setForm((prev) => applyTemplateToForm(prev, template))
  }

  function handleClose() {
    if (JSON.stringify(form) !== baselineRef.current) {
      const ok = window.confirm("Descartar as alterações desta proposta?")
      if (!ok) return
    }
    onClose()
  }

  function handleSubmit() {
    if (!form.clientName.trim()) return
    onSubmit(form)
  }

  return (
    <Sheet open={open} onOpenChange={(value) => !value && handleClose()}>
      <SheetContent className="flex flex-col gap-0 p-0 data-[side=right]:w-full sm:data-[side=right]:w-[94vw] sm:data-[side=right]:max-w-[94vw]" side="right">
        <SheetHeader className="border-b px-5 pb-4 pt-5 pr-12">
          <SheetTitle className="text-lg">
            {mode === "create" ? "Nova proposta" : "Editar proposta"}
          </SheetTitle>
          <p className="text-sm text-muted-foreground">
            Estruture a proposta em blocos e acompanhe a prévia profissional em tempo real.
          </p>
        </SheetHeader>

        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,0.95fr)_minmax(420px,0.8fr)]">
          <ScrollArea className="min-h-0 border-r">
            <div className="flex flex-col gap-6 p-5">
              <div className="rounded-xl border bg-muted/15 p-4">
                <div className="flex items-baseline justify-between gap-3">
                  <label className="text-sm font-medium text-muted-foreground">Comece por um template</label>
                  <span className="text-xs text-muted-foreground">Domínio e hospedagem marcados são mantidos</span>
                </div>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {PROPOSAL_TEMPLATES.map((template) => {
                    const active = template.id === activeTemplateId
                    const price = Number(template.totalValue)
                    return (
                      <button
                        key={template.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleApplyTemplate(template.id)}
                        className={cn(
                          "flex flex-col items-start gap-0.5 rounded-lg border bg-background px-3 py-2.5 text-left transition-colors",
                          active ? "border-foreground/40 ring-1 ring-foreground/20" : "hover:bg-muted/30"
                        )}
                      >
                        <span className="flex w-full items-center justify-between gap-2 text-sm font-medium">
                          {template.name}
                          {active ? <Check className="size-3.5" /> : null}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {price > 0 ? money(price) : "Valor sob consulta"} · {template.estimatedDeadline}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <FormSection title="Informações gerais">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label="Status">
                    <select
                      value={form.status}
                      onChange={(event) => set("status", event.target.value as ProposalStatus)}
                      className="h-10 w-full rounded-md border border-input bg-transparent px-3 text-base outline-none focus:border-ring focus:ring-[3px] focus:ring-ring/50"
                    >
                      {PROPOSAL_STATUS_OPTIONS.map((status) => (
                        <option key={status} value={status}>
                          {PROPOSAL_STATUS_LABEL[status]}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Cliente">
                    <Input
                      list="proposal-editor-clients"
                      value={form.clientName}
                      onChange={(event) => handleClientNameChange(event.target.value)}
                      placeholder="Nome do cliente ou empresa"
                      aria-invalid={!form.clientName.trim() || undefined}
                    />
                    <datalist id="proposal-editor-clients">
                      {clients.map((client) => (
                        <option key={client.id} value={client.name} />
                      ))}
                    </datalist>
                    <span className="text-xs text-muted-foreground">
                      {linkedClient
                        ? "Vinculada ao cliente cadastrado"
                        : form.clientId
                          ? "Vinculada a um cliente"
                          : form.clientName.trim()
                            ? "Cliente avulso — escolha da lista para vincular a um cadastro"
                            : "Obrigatório para salvar"}
                    </span>
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Data">
                      <Input
                        type="date"
                        value={form.proposalDate}
                        onChange={(event) => {
                          const proposalDate = event.target.value
                          setForm((prev) => ({
                            ...prev,
                            proposalDate,
                            validUntil: getProposalValidUntil(proposalDate),
                          }))
                        }}
                      />
                    </Field>
                    <Field label="Validade">
                      <Input type="date" value={form.validUntil} onChange={(event) => set("validUntil", event.target.value)} />
                    </Field>
                  </div>
                </div>
              </FormSection>

              <FormSection title="Objetivo do projeto">
                <Textarea
                  value={form.objective}
                  onChange={(event) => set("objective", event.target.value)}
                  placeholder="Desenvolver um website institucional para fortalecer a presença digital da empresa..."
                  className="min-h-[120px] resize-none"
                />
              </FormSection>

              <FormSection title="Escopo">
                <ScopeEditor scope={form.scope} onChange={(scope) => set("scope", scope)} />
              </FormSection>

              <FormSection title="Prazo">
                <Input
                  value={form.estimatedDeadline}
                  onChange={(event) => set("estimatedDeadline", event.target.value)}
                  placeholder="10 dias úteis"
                />
              </FormSection>

              <FormSection title="Investimento">
                <AddonToggle
                  label="Parceria (gratuito)"
                  detail="Zera o valor do desenvolvimento. Pagamento aparece como “A combinar” na proposta."
                  checked={partnership}
                  onToggle={togglePartnership}
                />
                {partnership ? (
                  <div className="space-y-4">
                    <div className="rounded-lg border border-dashed bg-muted/15 px-4 py-3 text-sm text-muted-foreground">
                      Desenvolvimento em parceria — sem cobrança. O cliente verá <strong className="text-foreground">Gratuito · Parceria</strong>. Domínio e hospedagem, se marcados abaixo, continuam cobrados à parte.
                    </div>
                    <Field label="Forma de pagamento">
                      <Input value={PARTNERSHIP_PAYMENT_METHOD} readOnly />
                    </Field>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field label="Valor do desenvolvimento">
                      <Input
                        type="number"
                        min={0}
                        value={developmentTotal > 0 ? String(developmentTotal) : ""}
                        onChange={(event) => handleDevelopmentChange(event.target.value)}
                        placeholder="4500"
                      />
                      {addonTotal > 0 ? (
                        <span className="text-xs text-muted-foreground">
                          Total com domínio/hospedagem: <strong className="text-foreground">{money(developmentTotal + addonTotal)}</strong>
                        </span>
                      ) : null}
                    </Field>
                    <Field label="Entrada">
                      <div className="grid grid-cols-[1fr_8rem] gap-2">
                        <Input value={form.entryValue} onChange={(event) => set("entryValue", event.target.value)} />
                        <select
                          value={form.entryMode}
                          onChange={(event) => set("entryMode", event.target.value as EntryMode)}
                          className="h-10 rounded-md border border-input bg-transparent px-3 text-base outline-none focus:border-ring focus:ring-[3px] focus:ring-ring/50"
                        >
                          <option value="percent">%</option>
                          <option value="value">R$</option>
                        </select>
                      </div>
                    </Field>
                    <Field label="Saldo restante">
                      <Input value={money(getRemainingValue(form))} readOnly />
                    </Field>
                    <Field label="Forma de pagamento">
                      <Input
                        value={form.paymentMethod}
                        onChange={(event) => set("paymentMethod", event.target.value)}
                        placeholder="50% na aprovação/publicação e 50% pra 30 dias"
                      />
                    </Field>
                  </div>
                )}
              </FormSection>

              <FormSection title="Domínio e Hospedagem">
                <p className="text-sm leading-relaxed text-muted-foreground">{PROPOSAL_ADDON_INTRO}</p>
                <div className="space-y-2">
                  <AddonToggle
                    label="Domínio"
                    detail={DOMAIN_ADDON_EXPLANATION}
                    price={DOMAIN_ADDON_PRICE}
                    firstYearFree={form.domainFirstYearFree}
                    checked={includeDomain}
                    onToggle={toggleDomain}
                  />
                  {includeDomain ? (
                    <FirstYearFreeOption
                      checked={form.domainFirstYearFree}
                      onToggle={toggleDomainFirstYearFree}
                    />
                  ) : null}
                </div>
                <div className="space-y-2">
                  <AddonToggle
                    label="Hospedagem"
                    detail={HOSTING_ADDON_EXPLANATION}
                    price={HOSTING_ADDON_PRICE}
                    firstYearFree={form.hostingFirstYearFree}
                    checked={includeHosting}
                    onToggle={toggleHosting}
                  />
                  {includeHosting ? (
                    <FirstYearFreeOption
                      checked={form.hostingFirstYearFree}
                      onToggle={toggleHostingFirstYearFree}
                    />
                  ) : null}
                </div>
              </FormSection>

              <FormSection title="Inclusos">
                <EditableList
                  label="Itens inclusos"
                  items={form.included}
                  onChange={handleIncludedChange}
                  placeholder="Design personalizado"
                />
              </FormSection>

              <FormSection title="Não inclusos">
                <EditableList
                  label="Itens não inclusos"
                  items={form.notIncluded}
                  onChange={(items) => set("notIncluded", items)}
                  placeholder="Hospedagem"
                />
              </FormSection>

              <FormSection title="Observações">
                <Textarea
                  value={form.notes}
                  onChange={(event) => set("notes", event.target.value)}
                  placeholder="Observações opcionais para condições, premissas ou próximos passos."
                  className="min-h-[100px] resize-none"
                />
              </FormSection>
            </div>
          </ScrollArea>

          <ScrollArea className="min-h-0 bg-muted/20">
            <div className="p-5">
              <ProposalPreview form={form} />
            </div>
          </ScrollArea>
        </div>

        <SheetFooter className="flex flex-row flex-wrap gap-2 border-t px-5 py-4">
          <Button variant="outline" onClick={() => printProposal(form)}>
            <Printer data-icon="inline-start" />
            Imprimir / PDF
          </Button>
          {issues.length > 0 ? (
            <p className="flex items-center gap-1.5 self-center text-xs text-muted-foreground">
              <AlertCircle className="size-3.5 shrink-0" />
              Falta preencher: {issues.join(", ")}
            </p>
          ) : null}
          <Button variant="ghost" className="ml-auto" onClick={handleClose}>
            Cancelar
          </Button>
          <Button onClick={handleSubmit} disabled={!form.clientName.trim()}>
            {mode === "create" ? "Salvar proposta" : "Salvar alterações"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
