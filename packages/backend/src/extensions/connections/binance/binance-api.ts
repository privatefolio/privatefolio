import {
  CoinMClient,
  MainClient,
  numberInString,
  RawAccountTrade,
  RestClientOptions,
  USDMClient,
} from "binance"
import { Timestamp } from "src/interfaces"
import { ONE_DAY } from "src/utils/formatting-utils"

import { BinanceRewardType } from "./binance-settings"

export interface BinanceDeposit {
  address: string
  addressTag: string
  amount: numberInString
  coin: string
  confirmTimes: string
  id?: string
  insertTime: Timestamp
  network: string
  status: number
  transferType: number
  txId: string
  unlockConfirm?: number
  walletType?: number
}
export interface BinanceWithdrawal {
  address: string
  amount: numberInString
  applyTime: string
  coin: string
  completeTime?: Timestamp
  confirmNo?: number
  id: string
  info?: string
  network: string
  status: number
  transactionFee: numberInString
  transferType: number | string
  txId: string
  txKey?: string
  walletType?: number
}
export interface BinanceTrade {
  baseAsset: string
  commission: numberInString
  commissionAsset: string
  id: number
  isBestMatch: boolean
  isBuyer: boolean
  isMaker: boolean
  orderId: number
  orderListId: number
  price: numberInString
  qty: numberInString
  quoteAsset: string
  quoteQty: numberInString
  symbol: string
  time: Timestamp
}
export interface BinancePair {
  baseAsset: string
  quoteAsset: string
  symbol: string
}
export interface BinanceReward {
  amount?: string
  asset: string
  lockPeriod?: string
  positionId?: string
  projectId?: string
  rewards?: string
  time: Timestamp
  type?: string
}
export interface BinanceMarginLoanRepayment {
  amount?: numberInString
  asset: string
  interest?: numberInString
  isolatedSymbol?: string
  principal: numberInString
  status: string
  timestamp: Timestamp
  txId: number
}
export interface BinanceMarginTrade extends BinanceTrade {
  isIsolated?: boolean
}
export type BinanceMarginTransferType = "ISOLATED_MARGIN" | "CROSS_MARGIN"
export interface BinanceMarginTransfer {
  amount: string
  asset: string
  fromSymbol?: string
  status: string
  timestamp: Timestamp
  toSymbol?: string
  transFrom?: string
  transTo?: string
  txId: number
  type: string
}
export interface BinanceMarginLiquidation {
  avgPrice: string
  executedQty: string
  isIsolated: boolean
  orderId: number
  price: string
  qty: string
  side: string
  symbol: string
  time?: Timestamp
  timeInForce: string
  updatedTime: Timestamp
}
export interface BinanceUsdFuturesTrades {
  baseAsset: string
  buyer: boolean
  commission: numberInString
  commissionAsset: string
  id: number
  maker: boolean
  orderId: number
  positionSide: string
  price: numberInString
  qty: numberInString
  quoteAsset: string
  quoteQty: numberInString
  realizedPnl: numberInString
  side: string
  symbol: string
  time: Timestamp
}
export interface BinanceCoinFuturesTrades {
  baseAsset: string
  baseQty: numberInString
  buyer: boolean
  commission: numberInString
  commissionAsset: string
  id: number
  maker: boolean
  marginAsset: string
  orderId: number
  pair: string
  positionSide: string
  price: numberInString
  qty: numberInString
  quoteAsset: string
  realizedPnl: numberInString
  side: string
  symbol: string
  time: Timestamp
}
export interface BinanceCoinFuturesIncome {
  asset: string
  income: string
  incomeType: string
  info: string
  symbol?: string
  time: Timestamp
  tradeId: string
  tranId: number
}
export interface BinanceUsdFuturesIncome {
  asset: string
  income: string
  incomeType: string
  info: string
  symbol?: string
  time: Timestamp
  tradeId: string
  tranId: number
}

interface BinanceApiErrorBody {
  code?: number
  headers?: Record<string, unknown>
  message?: string
}

function isBinanceApiErrorBody(error: unknown): error is BinanceApiErrorBody {
  return typeof error === "object" && error !== null && ("code" in error || "message" in error)
}

/**
 * The `binance` package rejects failed requests with a plain object
 * ({ code, message, headers, ... }), while Privatefolio inspects errors through
 * `String(error)`: pagination aborts on rate limits by looking for "429", the
 * margin helpers look for "does not exist", and the read-only key check looks for
 * "-2015". Turning those rejections into `Error("Binance: ...")` keeps that
 * behaviour, and the error messages users see, unchanged.
 */
function toBinanceError(error: unknown): unknown {
  if (error instanceof Error || typeof error === "string" || !isBinanceApiErrorBody(error)) {
    return error
  }

  const { code, headers, message } = error

  if (code === -1003) {
    const retryAfter = headers?.["retry-after"]
    const suffix = typeof retryAfter === "string" ? `, retry after: ${retryAfter}` : ""
    return new Error(`Binance: 429 Rate limited${suffix}`)
  }

  const prefix = code !== undefined ? `${code} ` : ""
  return new Error(`Binance: ${prefix}${message ?? "Unknown error"}`)
}

const clientOptions = (apiKey: string, apiSecret: string): RestClientOptions => ({
  api_key: apiKey,
  api_secret: apiSecret,
  filterUndefinedParams: true,
  recvWindow: 60000,
})

// Every REST request goes through `_call`, so normalising rejections here keeps the
// public methods free of per-call error wrappers.
class SpotClient extends MainClient {
  override async _call(...args: Parameters<MainClient["_call"]>) {
    try {
      return await super._call(...args)
    } catch (error) {
      throw toBinanceError(error)
    }
  }

  constructor(apiKey: string, apiSecret: string) {
    super(clientOptions(apiKey, apiSecret))
  }
}

class UsdFuturesClient extends USDMClient {
  override async _call(...args: Parameters<USDMClient["_call"]>) {
    try {
      return await super._call(...args)
    } catch (error) {
      throw toBinanceError(error)
    }
  }

  constructor(apiKey: string, apiSecret: string) {
    super(clientOptions(apiKey, apiSecret))
  }
}

class CoinFuturesClient extends CoinMClient {
  override async _call(...args: Parameters<CoinMClient["_call"]>) {
    try {
      return await super._call(...args)
    } catch (error) {
      throw toBinanceError(error)
    }
  }

  constructor(apiKey: string, apiSecret: string) {
    super(clientOptions(apiKey, apiSecret))
  }
}

function isMissingMarginPairError(error: unknown) {
  return String(error).includes("does not exist")
}

export class BinanceApi {
  private readonly coinm: CoinMClient
  private readonly spot: MainClient
  private readonly usdm: USDMClient

  // eslint-disable-next-line @typescript-eslint/member-ordering
  constructor(apiKey: string, apiSecret: string) {
    this.coinm = new CoinFuturesClient(apiKey, apiSecret)
    this.spot = new SpotClient(apiKey, apiSecret)
    this.usdm = new UsdFuturesClient(apiKey, apiSecret)
  }

  // https://developers.binance.com/docs/wallet/capital/deposite-history
  async getDeposits(start: Timestamp, end: Timestamp): Promise<BinanceDeposit[]> {
    return await this.spot.getDepositHistory({ endTime: end, startTime: start })
  }

  // https://developers.binance.com/docs/wallet/capital/withdraw-history
  async getWithdrawals(start: number, end: number): Promise<BinanceWithdrawal[]> {
    return await this.spot.getWithdrawHistory({ endTime: end, startTime: start })
  }

  // https://developers.binance.com/docs/binance-spot-api-docs/rest-api/general-endpoints#exchangeInfo
  // eslint-disable-next-line @typescript-eslint/member-ordering
  async getPairs(): Promise<BinancePair[]> {
    const data = await this.spot.getExchangeInfo()

    return data.symbols.map((x) => ({
      baseAsset: x.baseAsset,
      quoteAsset: x.quoteAsset,
      symbol: x.symbol,
    }))
  }

  // https://developers.binance.com/docs/binance-spot-api-docs/rest-api/account-endpoints#account-trade-list-user_data
  async getTrades(symbol: BinancePair, start: Timestamp, end: Timestamp): Promise<BinanceTrade[]> {
    const data = await this.spot.getAccountTradeList({ symbol: symbol.symbol })

    return data
      .map((x) => ({ ...x, baseAsset: symbol.baseAsset, quoteAsset: symbol.quoteAsset }))
      .filter((x) => x.time > start && x.time < end)
  }

  // https://developers.binance.com/docs/simple_earn/history/Get-Flexible-Rewards-History
  // eslint-disable-next-line @typescript-eslint/member-ordering
  async getFlexibleRewards(
    start: number,
    end: number,
    rewardType: BinanceRewardType
  ): Promise<BinanceReward[]> {
    const data = await this.spot.getFlexibleRewardsHistory({
      endTime: end,
      size: 100,
      startTime: start,
      type: rewardType,
    })
    return data.rows
  }

  // https://developers.binance.com/docs/simple_earn/history/Get-Locked-Rewards-History
  async getLockedRewards(start: number, end: number): Promise<BinanceReward[]> {
    const data = await this.spot.getLockedRewardsHistory({
      endTime: end,
      size: 100,
      startTime: start,
    })
    return data.rows
  }

  // https://developers.binance.com/docs/margin_trading/borrow-and-repay/Query-Borrow-Repay
  async getMarginLoansAndRepayments(
    start: number,
    end: number,
    type: "BORROW" | "REPAY",
    isolatedSymbol?: string
  ): Promise<BinanceMarginLoanRepayment[]> {
    if (isolatedSymbol && end - start > 30 * ONE_DAY) {
      throw new Error("Binance: getMarginLoansAndRepayments: maximum window is 30 days (isolated)")
    }
    if (!isolatedSymbol && end - start > 7 * ONE_DAY) {
      throw new Error("Binance: getMarginLoansAndRepayments: maximum window is 7 days")
    }

    try {
      const data = await this.spot.getMarginAccountBorrowRepayRecords({
        endTime: end,
        isolatedSymbol,
        startTime: start,
        type,
      })

      return data.rows
        .filter((x) => (isolatedSymbol ? x.isolatedSymbol === isolatedSymbol : !x.isolatedSymbol))
        .filter((x) => x.timestamp > start && x.timestamp < end)
    } catch (error) {
      if (isMissingMarginPairError(error)) throw new Error(`Pair ${isolatedSymbol} does not exist`)

      throw error
    }
  }

  // https://developers.binance.com/docs/margin_trading/trade/Query-Margin-Account-Trade-List
  async getMarginTrades(
    symbol: BinancePair,
    isIsolated: boolean,
    start: number,
    end: number
  ): Promise<BinanceMarginTrade[]> {
    try {
      const data: RawAccountTrade[] = await this.spot.queryMarginAccountTradeList({
        isIsolated: isIsolated ? "TRUE" : "FALSE",
        symbol: symbol.symbol,
      })

      return data
        .map((x) => ({ ...x, baseAsset: symbol.baseAsset, quoteAsset: symbol.quoteAsset }))
        .filter((x) => x.time > start && x.time < end)
    } catch (error) {
      if (isMissingMarginPairError(error)) throw new Error(`Pair ${symbol.symbol} does not exist`)

      throw error
    }
  }

  // https://developers.binance.com/docs/margin_trading/transfer
  async getMarginTransfers(
    start: number,
    end: number,
    isolated: boolean
  ): Promise<BinanceMarginTransfer[]> {
    const data = await this.spot.getCrossMarginTransferHistory({ endTime: end, startTime: start })

    return data.rows.filter((x) =>
      isolated
        ? x.transFrom === "ISOLATED_MARGIN" || x.transTo === "ISOLATED_MARGIN"
        : x.transFrom === "CROSS_MARGIN" || x.transTo === "CROSS_MARGIN"
    )
  }

  // https://developers.binance.com/docs/margin_trading/trade
  // eslint-disable-next-line @typescript-eslint/member-ordering
  async getMarginLiquidation(
    start: number,
    end: number,
    isolatedSymbol?: string
  ): Promise<BinanceMarginLiquidation[]> {
    try {
      const data = await this.spot.getMarginForceLiquidationRecord(
        isolatedSymbol ? { isolatedSymbol } : { endTime: end, startTime: start }
      )

      return data.rows
        .filter((x) => (isolatedSymbol ? x.isIsolated : !x.isIsolated))
        .filter((x) => x.updatedTime > start && x.updatedTime < end)
    } catch (error) {
      if (isMissingMarginPairError(error)) throw new Error(`Pair ${isolatedSymbol} does not exist`)

      throw error
    }
  }

  // https://developers.binance.com/docs/derivatives/usds-margined-futures/market-data/rest-api/Exchange-Information
  async getUsdFuturesPairs(): Promise<BinancePair[]> {
    const data = await this.usdm.getExchangeInfo()

    return data.symbols.map((x) => ({
      baseAsset: x.baseAsset,
      quoteAsset: x.quoteAsset,
      symbol: x.symbol,
    }))
  }

  // https://developers.binance.com/docs/derivatives/usds-margined-futures/trade/rest-api/Account-Trade-List
  async getUsdFuturesTrades(
    symbol: BinancePair,
    start: number,
    end: number
  ): Promise<BinanceUsdFuturesTrades[]> {
    const data = await this.usdm.getAccountTrades({ symbol: symbol.symbol })

    return data
      .map((x) => ({ ...x, baseAsset: symbol.baseAsset, quoteAsset: symbol.quoteAsset }))
      .filter((x) => x.time > start && x.time < end)
  }

  // https://developers.binance.com/docs/derivatives/coin-margined-futures/market-data/rest-api/Exchange-Information
  // eslint-disable-next-line @typescript-eslint/member-ordering
  async getCoinFuturesSymbols(): Promise<BinancePair[]> {
    const data = await this.coinm.getExchangeInfo()

    return data.symbols.map((x) => ({
      baseAsset: x.baseAsset,
      quoteAsset: x.quoteAsset,
      symbol: x.pair,
    }))
  }

  // https://developers.binance.com/docs/derivatives/coin-margined-futures/trade/rest-api/Account-Trade-List
  async getCoinFuturesTrades(
    symbol: BinancePair,
    start: number,
    end: number
  ): Promise<BinanceCoinFuturesTrades[]> {
    const data = await this.coinm.getAccountTrades({ pair: symbol.symbol })

    return data
      .map((x) => ({ ...x, baseAsset: symbol.baseAsset, quoteAsset: symbol.quoteAsset }))
      .filter((x) => x.time > start && x.time < end)
  }

  // https://developers.binance.com/docs/derivatives/coin-margined-futures/account/rest-api/Get-Income-History
  // eslint-disable-next-line @typescript-eslint/member-ordering
  async getCoinFuturesIncome(start: number, end: number): Promise<BinanceCoinFuturesIncome[]> {
    return await this.coinm.getIncomeHistory({ endTime: end, limit: 1000, startTime: start })
  }

  // https://developers.binance.com/docs/derivatives/usds-margined-futures/account/rest-api/Get-Income-History
  async getUsdFuturesIncome(start: number, end: number): Promise<BinanceUsdFuturesIncome[]> {
    return await this.usdm.getIncomeHistory({ endTime: end, limit: 1000, startTime: start })
  }

  // eslint-disable-next-line @typescript-eslint/member-ordering
  async getAccount() {
    return await this.spot.getAccountInformation()
  }

  async placeTestOrder() {
    return await this.spot.testNewOrder({
      quantity: 10,
      side: "BUY",
      symbol: "USDCUSDT",
      type: "MARKET",
    })
  }

  // eslint-disable-next-line @typescript-eslint/member-ordering
  async ensureReadOnlyPermissions() {
    try {
      await this.placeTestOrder()
    } catch (error) {
      const errorMessage = String(error)
      if (
        errorMessage.includes("-2015") ||
        errorMessage.includes("Invalid API-key, IP, or permissions for action") ||
        errorMessage.includes("permissions for action")
      ) {
        return
      }
      throw error
    }
    throw new Error("API key has trading permissions. For better security use read-only API keys.")
  }
}
