"use client"

import { useEffect, useRef, useState } from "react"
import { AlertCircle, Check, Plus, Printer, X } from "lucide-react"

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
  applyCustomTemplateToForm,
  applyTemplateToForm,
  createPriceItem,
  CUSTOM_PROPOSAL_TEMPLATE_ID,
  PROPOSAL_SECTION_DEFAULT_TITLES,
  PROPOSAL_SECTION_KEYS,
  type ProposalCustomForm,
  type ProposalSectionKey,
  buildDomainIncludedLabel,
  buildHostingIncludedLabel,
  DOMAIN_ADDON_PRICE,
  EMPTY_PROPOSAL_FORM,
  getActiveProposalTemplateId,
  getDefaultProposalDate,
  getProposalFormIssues,
  getProposalAddonOptions,
  getProposalAddonTotal,
  getProposalValidUntil,
  hasProposalDomain,
  hasProposalHosting,
  isAddonLabel,
  isDomainAddonLabel,
  isHostingAddonLabel,
  HOSTING_ADDON_PRICE,
  PARTNERSHIP_PAYMENT_METHOD,
  PROPOSAL_STATUS_LABEL,
  PROPOSAL_STATUS_OPTIONS,
  PROPOSAL_TEMPLATES,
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

function getDevelopment(form: ProposalForm) {
  if (form.isPartnership) return 0
  const addons = getProposalAddonTotal(form.included, getProposalAddonOptions(form))
  return Math.max(parseNumber(form.totalValue) - addons, 0)
}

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
  const developmentBeforePartnershipRef = useRef(0)
  // Texto cru do campo enquanto se digita (ex.: "1500,"), para não reformatar a cada tecla.
  const [developmentDraft, setDevelopmentDraft] = useState<string | null>(null)

  // Reinicia o rascunho só quando o editor abre. O pai recria initialForm a cada render,
  // então depender dele apagaria o que está sendo digitado a cada atualização da lista.
  useEffect(() => {
    if (!open) return
    const fresh = withFreshDates(initialForm, mode)
    baselineRef.current = JSON.stringify(fresh)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDevelopmentDraft(null)
    setForm(fresh)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const includeDomain = hasProposalDomain(form.included)
  const includeHosting = hasProposalHosting(form.included)
  const addonOptions = getProposalAddonOptions(form)
  const partnership = form.isPartnership
  const addonTotal = getProposalAddonTotal(form.included, addonOptions)
  const developmentTotal = getDevelopment(form)
  const activeTemplateId = getActiveProposalTemplateId(form)
  const listPriceNumber = parseNumber(form.listPrice)
  const issues = getProposalFormIssues(form)
  const linkedClient = form.clientId ? clients.find((client) => client.id === form.clientId) : null
  const editableIncluded = form.included.filter((item) => !isAddonLabel(item))

  function set<K extends keyof ProposalForm>(field: K, value: ProposalForm[K]) {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  /** Total = desenvolvimento + domínio + hospedagem cobrados. Sempre soma, nunca desconta do site. */
  function withDevelopment(next: ProposalForm, development: number): ProposalForm {
    const addons = getProposalAddonTotal(next.included, getProposalAddonOptions(next))
    const total = (next.isPartnership ? 0 : development) + addons
    return { ...next, totalValue: total > 0 ? String(total) : "" }
  }

  function togglePartnership(checked: boolean) {
    setDevelopmentDraft(null)
    if (checked) developmentBeforePartnershipRef.current = getDevelopment(form)
    setForm((prev) => {
      const development = prev.isPartnership ? developmentBeforePartnershipRef.current : getDevelopment(prev)
      if (!checked) {
        return withDevelopment(
          {
            ...prev,
            isPartnership: false,
            paymentMethod:
              prev.paymentMethod === PARTNERSHIP_PAYMENT_METHOD
                ? EMPTY_PROPOSAL_FORM.paymentMethod
                : prev.paymentMethod || EMPTY_PROPOSAL_FORM.paymentMethod,
          },
          development
        )
      }
      const next = { ...prev, isPartnership: true, paymentMethod: PARTNERSHIP_PAYMENT_METHOD }
      const addons = getProposalAddonTotal(next.included, getProposalAddonOptions(next))
      return withDevelopment({ ...next, entryValue: addons > 0 ? prev.entryValue : "0" }, 0)
    })
  }

  function setAddon(kind: "domain" | "hosting", enabled: boolean, firstYearFree: boolean) {
    setForm((prev) => {
      const development = getDevelopment(prev)
      const isKind = kind === "domain" ? isDomainAddonLabel : isHostingAddonLabel
      const label = kind === "domain" ? buildDomainIncludedLabel(firstYearFree) : buildHostingIncludedLabel(firstYearFree)
      const included = enabled ? [...prev.included.filter((item) => !isKind(item)), label] : prev.included.filter((item) => !isKind(item))
      const next: ProposalForm = {
        ...prev,
        included,
        ...(kind === "domain"
          ? { domainFirstYearFree: enabled && firstYearFree }
          : { hostingFirstYearFree: enabled && firstYearFree }),
      }
      return withDevelopment(next, development)
    })
  }

  function handleIncludedChange(items: string[]) {
    // A lista editável não mostra os itens de domínio/hospedagem do card; eles são preservados aqui.
    setForm((prev) => ({ ...prev, included: [...items, ...prev.included.filter(isAddonLabel)] }))
  }

  function handleClientNameChange(clientName: string) {
    const normalized = clientName.trim().toLowerCase()
    const match = normalized ? clients.find((client) => client.name.trim().toLowerCase() === normalized) : null
    setForm((prev) => ({ ...prev, clientName, clientId: match?.id ?? "" }))
  }

  function handleDevelopmentChange(value: string) {
    setDevelopmentDraft(value)
    setForm((prev) => withDevelopment(prev, Math.max(parseNumber(value), 0)))
  }

  function handleApplyTemplate(templateId: string) {
    const isCustom = templateId === CUSTOM_PROPOSAL_TEMPLATE_ID
    const template = PROPOSAL_TEMPLATES.find((item) => item.id === templateId)
    if (!isCustom && !template) return
    if (activeTemplateId === templateId) return
    const hasContent = Boolean(form.objective.trim() || form.scope.length || form.notes.trim())
    if (hasContent) {
      const ok = window.confirm(
        isCustom
          ? "Começar uma proposta personalizada em branco? Objetivo, escopo, prazo, valor e itens serão limpos."
          : `Aplicar o template “${template!.name}”? Objetivo, escopo, prazo, valor e itens inclusos serão substituídos.`
      )
      if (!ok) return
    }
    setDevelopmentDraft(null)
    setForm((prev) => (isCustom ? applyCustomTemplateToForm(prev) : applyTemplateToForm(prev, template!)))
  }

  function updateCustom(update: (custom: ProposalCustomForm) => ProposalCustomForm) {
    setForm((prev) => {
      if (!prev.custom) return prev
      const custom = update(prev.custom)
      const sum = custom.priceItems.reduce((total, item) => total + Math.max(parseNumber(item.value), 0), 0)
      return withDevelopment({ ...prev, custom }, sum)
    })
  }

  function updatePriceItem(id: string, field: "name" | "value", value: string) {
    updateCustom((custom) => ({
      ...custom,
      priceItems: custom.priceItems.map((item) => (item.id === id ? { ...item, [field]: value } : item)),
    }))
  }

  function setSectionTitle(key: ProposalSectionKey, value: string) {
    setForm((prev) =>
      prev.custom ? { ...prev, custom: { ...prev.custom, sectionTitles: { ...prev.custom.sectionTitles, [key]: value } } } : prev
    )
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
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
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
                  <button
                    type="button"
                    aria-pressed={activeTemplateId === CUSTOM_PROPOSAL_TEMPLATE_ID}
                    onClick={() => handleApplyTemplate(CUSTOM_PROPOSAL_TEMPLATE_ID)}
                    className={cn(
                      "flex flex-col items-start gap-0.5 rounded-lg border border-dashed bg-background px-3 py-2.5 text-left transition-colors",
                      activeTemplateId === CUSTOM_PROPOSAL_TEMPLATE_ID
                        ? "border-solid border-foreground/40 ring-1 ring-foreground/20"
                        : "hover:bg-muted/30"
                    )}
                  >
                    <span className="flex w-full items-center justify-between gap-2 text-sm font-medium">
                      Personalizada
                      {activeTemplateId === CUSTOM_PROPOSAL_TEMPLATE_ID ? <Check className="size-3.5" /> : null}
                    </span>
                    <span className="text-xs text-muted-foreground">Nome, itens e seções do seu jeito</span>
                  </button>
                </div>
              </div>

              <FormSection title="Informações gerais">
                {form.custom ? (
                  <Field label="Nome da proposta">
                    <Input
                      value={form.title}
                      onChange={(event) => set("title", event.target.value)}
                      placeholder="Ex.: Identidade visual, Landing page, Consultoria"
                    />
                  </Field>
                ) : null}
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
                    {form.custom ? (
                      <div className="flex flex-col gap-2 sm:col-span-2">
                        <label className="text-sm font-medium text-muted-foreground">Itens do investimento</label>
                        {form.custom.priceItems.map((item, index) => (
                          <div key={item.id} className="grid grid-cols-[minmax(0,1fr)_9rem_auto] gap-2">
                            <Input
                              value={item.name}
                              onChange={(event) => updatePriceItem(item.id, "name", event.target.value)}
                              placeholder={index === 0 ? "Ex.: Logo" : "Nome do item"}
                              aria-label="Nome do item"
                            />
                            <Input
                              type="number"
                              min={0}
                              value={item.value}
                              onChange={(event) => updatePriceItem(item.id, "value", event.target.value)}
                              placeholder="Valor"
                              aria-label="Valor do item"
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label="Remover item"
                              disabled={form.custom!.priceItems.length === 1}
                              onClick={() =>
                                updateCustom((custom) => ({
                                  ...custom,
                                  priceItems: custom.priceItems.filter((current) => current.id !== item.id),
                                }))
                              }
                            >
                              <X />
                            </Button>
                          </div>
                        ))}
                        <div className="flex items-center justify-between gap-3">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => updateCustom((custom) => ({ ...custom, priceItems: [...custom.priceItems, createPriceItem()] }))}
                          >
                            <Plus data-icon="inline-start" />
                            Adicionar item
                          </Button>
                          <span className="text-xs text-muted-foreground">
                            Soma dos itens: <strong className="text-foreground">{money(developmentTotal)}</strong>
                            {addonTotal > 0 ? (
                              <>
                                {" "}· com domínio/hospedagem: <strong className="text-foreground">{money(developmentTotal + addonTotal)}</strong>
                              </>
                            ) : null}
                          </span>
                        </div>
                      </div>
                    ) : (
                    <Field label="Valor do desenvolvimento">
                      <Input
                        type="number"
                        min={0}
                        value={developmentDraft ?? (developmentTotal > 0 ? String(developmentTotal) : "")}
                        onChange={(event) => handleDevelopmentChange(event.target.value)}
                        placeholder="4500"
                      />
                      {addonTotal > 0 ? (
                        <span className="text-xs text-muted-foreground">
                          Valor total com domínio/hospedagem: <strong className="text-foreground">{money(developmentTotal + addonTotal)}</strong>
                        </span>
                      ) : null}
                    </Field>
                    )}
                    <Field label="Valor cheio (aparece riscado)">
                      <Input
                        type="number"
                        min={0}
                        value={form.listPrice}
                        onChange={(event) => set("listPrice", event.target.value)}
                        placeholder={form.custom ? "Valor sem desconto" : "Preço do plano"}
                      />
                      <span className="text-xs text-muted-foreground">
                        {listPriceNumber > 0 && listPriceNumber > developmentTotal && developmentTotal > 0
                          ? `Cliente verá ${money(listPriceNumber)} riscado · desconto de ${Math.round(((listPriceNumber - developmentTotal) / listPriceNumber) * 100)}% no desenvolvimento`
                          : listPriceNumber > 0
                            ? "Só aparece riscado quando o desenvolvimento for menor que este valor"
                            : form.custom
                              ? "Opcional. Aparece riscado quando os itens somam menos que este valor"
                              : "Opcional. O template preenche com o preço do plano"}
                      </span>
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
                    onToggle={(checked) => setAddon("domain", checked, form.domainFirstYearFree)}
                  />
                  {includeDomain ? (
                    <FirstYearFreeOption
                      checked={form.domainFirstYearFree}
                      onToggle={(checked) => setAddon("domain", true, checked)}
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
                    onToggle={(checked) => setAddon("hosting", checked, form.hostingFirstYearFree)}
                  />
                  {includeHosting ? (
                    <FirstYearFreeOption
                      checked={form.hostingFirstYearFree}
                      onToggle={(checked) => setAddon("hosting", true, checked)}
                    />
                  ) : null}
                </div>
              </FormSection>

              <FormSection title="Inclusos">
                <EditableList
                  label="Itens inclusos"
                  items={editableIncluded}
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

              {form.custom ? (
                <FormSection title="Títulos das seções">
                  <p className="text-sm text-muted-foreground">Deixe em branco para usar o título padrão.</p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {PROPOSAL_SECTION_KEYS.map((key) => (
                      <Field key={key} label={PROPOSAL_SECTION_DEFAULT_TITLES[key]}>
                        <Input
                          value={form.custom!.sectionTitles[key]}
                          onChange={(event) => setSectionTitle(key, event.target.value)}
                          placeholder={PROPOSAL_SECTION_DEFAULT_TITLES[key]}
                        />
                      </Field>
                    ))}
                  </div>
                </FormSection>
              ) : null}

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
