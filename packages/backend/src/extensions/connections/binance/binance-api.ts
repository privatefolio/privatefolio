import { CoinMClient, MainClient, USDMClient } from "binance"
import { Timestamp } from "src/interfaces"
import { ONE_DAY } from "src/utils/formatting-utils"

import { BinanceRewardType } from "./binance-settings"

export interface BinanceDeposit {
  address: string
  addressTag: string
  amount: string
  coin: string
  confirmTimes: string
  id: string
  insertTime: Timestamp
  network: string
  status: number
  transferType: number
  txId: string
  unlockConfirm: number
  walletType: number
}
export interface BinanceWithdrawal {
  address: string
  amount: string
  applyTime: Timestamp
  coin: string
  completeTime: Timestamp
  confirmNo: number
  id: string
  info: string
  network: string
  status: number
  transactionFee: string
  transferType: number
  txId: string
  txKey: string
  walletType: number
}
export interface BinanceTrade {
  baseAsset: string
  commission: string
  commissionAsset: string
  id: number
  isBestMatch: boolean
  isBuyer: boolean
  isMaker: boolean
  orderId: number
  orderListId: number
  price: string
  qty: string
  quoteAsset: string
  quoteQty: string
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
  amount: string
  asset: string
  interest: string
  isolatedSymbol: string
  principal: string
  status: string
  timestamp: Timestamp
  txId: number
}
export interface BinanceMarginTrade extends BinanceTrade {
  isIsolated: boolean
}
export type BinanceMarginTransferType = "ISOLATED_MARGIN" | "CROSS_MARGIN"
export interface BinanceMarginTransfer {
  amount: string
  asset: string
  fromSymbol: string
  status: string
  timestamp: Timestamp
  toSymbol: string
  transFrom: BinanceMarginTransferType
  transTo: BinanceMarginTransferType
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
  time: Timestamp
  timeInForce: string
  updatedTime: Timestamp
}
export interface BinanceUsdFuturesTrades {
  baseAsset: string
  buyer: boolean
  commission: string
  commissionAsset: string
  id: number
  maker: boolean
  orderId: number
  positionSide: string
  price: string
  qty: string
  quoteAsset: string
  quoteQty: string
  realizedPnl: string
  side: string
  symbol: string
  time: Timestamp
}
export interface BinanceCoinFuturesTrades {
  baseAsset: string
  baseQty: string
  buyer: boolean
  commission: string
  commissionAsset: string
  id: number
  maker: boolean
  marginAsset: string
  orderId: number
  pair: string
  positionSide: string
  price: string
  qty: string
  quoteAsset: string
  realizedPnl: string
  side: string
  symbol: string
  time: Timestamp
}
export interface BinanceCoinFuturesIncome {
  asset: string
  income: string
  incomeType: string
  info: string
  symbol: string
  time: Timestamp
  tradeId: string
  tranId: number
}
export interface BinanceUsdFuturesIncome {
  asset: string
  income: string
  incomeType: string
  info: string
  symbol: string
  time: Timestamp
  tradeId: number
  tranId: string
}

function toBinanceError(error: unknown) {
  if (error instanceof Error) return error
  if (typeof error === "string") return new Error(`Binance: ${error}`)

  const { code, headers, message } = (error ?? {}) as {
    code?: number
    headers?: Record<string, string>
    message?: string
  }

  if (code === -1003) {
    const retryAfter = headers?.["retry-after"]
    return new Error(`Binance: 429 Rate limited${retryAfter ? `, retry after: ${retryAfter}` : ""}`)
  }

  const prefix = code !== undefined ? `${code} ` : ""
  return new Error(`Binance: ${prefix}${message ?? "Unknown error"}`)
}

async function call<T>(request: Promise<T>): Promise<T> {
  try {
    return await request
  } catch (error) {
    throw toBinanceError(error)
  }
}

export class BinanceApi {
  private readonly coinm: CoinMClient
  private readonly spot: MainClient
  private readonly usdm: USDMClient

  // eslint-disable-next-line @typescript-eslint/member-ordering
  constructor(apiKey: string, apiSecret: string) {
    const options = {
      api_key: apiKey,
      api_secret: apiSecret,
      filterUndefinedParams: true,
      recvWindow: 60000,
    }

    this.coinm = new CoinMClient(options)
    this.spot = new MainClient(options)
    this.usdm = new USDMClient(options)
  }

  // https://developers.binance.com/docs/wallet/capital/deposite-history
  async getDeposits(start: Timestamp, end: Timestamp) {
    const data = await call(this.spot.getDepositHistory({ endTime: end, startTime: start }))
    return data as unknown as BinanceDeposit[]
  }

  // https://developers.binance.com/docs/wallet/capital/withdraw-history
  async getWithdrawals(start: number, end: number) {
    const data = await call(this.spot.getWithdrawHistory({ endTime: end, startTime: start }))
    return data as unknown as BinanceWithdrawal[]
  }

  // https://developers.binance.com/docs/binance-spot-api-docs/rest-api/general-endpoints#exchangeInfo
  // eslint-disable-next-line @typescript-eslint/member-ordering
  async getPairs() {
    const data = await call(this.spot.getExchangeInfo())

    const symbols: BinancePair[] = data.symbols.map((x) => ({
      baseAsset: x.baseAsset,
      quoteAsset: x.quoteAsset,
      symbol: x.symbol,
    }))
    return symbols
  }

  // https://developers.binance.com/docs/binance-spot-api-docs/rest-api/account-endpoints#account-trade-list-user_data
  async getTrades(symbol: BinancePair, start: Timestamp, end: Timestamp) {
    const data = await call(this.spot.getAccountTradeList({ symbol: symbol.symbol }))

    return (data as unknown as BinanceTrade[])
      .map((x) => ({ ...x, baseAsset: symbol.baseAsset, quoteAsset: symbol.quoteAsset }))
      .filter((x) => x.time > start && x.time < end) as BinanceTrade[]
  }

  // https://developers.binance.com/docs/simple_earn/history/Get-Flexible-Rewards-History
  // eslint-disable-next-line @typescript-eslint/member-ordering
  async getFlexibleRewards(start: number, end: number, rewardType: BinanceRewardType) {
    const data = await call(
      this.spot.getFlexibleRewardsHistory({
        endTime: end,
        size: 100,
        startTime: start,
        type: rewardType,
      })
    )
    return data.rows as unknown as BinanceReward[]
  }

  // https://developers.binance.com/docs/simple_earn/history/Get-Locked-Rewards-History
  async getLockedRewards(start: number, end: number) {
    const data = await call(
      this.spot.getLockedRewardsHistory({ endTime: end, size: 100, startTime: start })
    )
    return data.rows as unknown as BinanceReward[]
  }

  // https://developers.binance.com/docs/margin_trading/borrow-and-repay/Query-Borrow-Repay
  async getMarginLoansAndRepayments(
    start: number,
    end: number,
    type: string,
    isolatedSymbol?: string
  ): Promise<Array<BinanceMarginLoanRepayment>> {
    if (isolatedSymbol && end - start > 30 * ONE_DAY) {
      throw new Error("Binance: getMarginLoansAndRepayments: maximum window is 30 days (isolated)")
    }
    if (!isolatedSymbol && end - start > 7 * ONE_DAY) {
      throw new Error("Binance: getMarginLoansAndRepayments: maximum window is 7 days")
    }

    try {
      const data = await call(
        this.spot.getMarginAccountBorrowRepayRecords({
          endTime: end,
          isolatedSymbol,
          startTime: start,
          type: type as "BORROW" | "REPAY",
        })
      )

      return (data.rows as unknown as BinanceMarginLoanRepayment[])
        .filter((x) => (isolatedSymbol ? x.isolatedSymbol === isolatedSymbol : !x.isolatedSymbol))
        .filter((x) => x.timestamp > start && x.timestamp < end)
    } catch (error) {
      if (String(error).includes("does not exist"))
        throw new Error(`Pair ${isolatedSymbol} does not exist`)

      throw error
    }
  }

  // https://developers.binance.com/docs/margin_trading/trade/Query-Margin-Account-Trade-List
  async getMarginTrades(symbol: BinancePair, isIsolated: boolean, start: number, end: number) {
    try {
      const data = await call(
        this.spot.queryMarginAccountTradeList({
          isIsolated: isIsolated ? "TRUE" : "FALSE",
          symbol: symbol.symbol,
        })
      )

      return (
        data.map((x) => ({
          ...x,
          baseAsset: symbol.baseAsset,
          quoteAsset: symbol.quoteAsset,
        })) as BinanceMarginTrade[]
      ).filter((x) => x.time > start && x.time < end)
    } catch (error) {
      if (String(error).includes("does not exist"))
        throw new Error(`Pair ${symbol.symbol} does not exist`)

      throw error
    }
  }

  // https://developers.binance.com/docs/margin_trading/transfer
  async getMarginTransfers(start: number, end: number, isolated: boolean) {
    const data = await call(
      this.spot.getCrossMarginTransferHistory({ endTime: end, startTime: start })
    )

    return (data.rows as unknown as BinanceMarginTransfer[]).filter((x) =>
      isolated
        ? x.transFrom === "ISOLATED_MARGIN" || x.transTo === "ISOLATED_MARGIN"
        : x.transFrom === "CROSS_MARGIN" || x.transTo === "CROSS_MARGIN"
    )
  }

  // https://developers.binance.com/docs/margin_trading/trade
  // eslint-disable-next-line @typescript-eslint/member-ordering
  async getMarginLiquidation(start: number, end: number, isolatedSymbol?: string) {
    try {
      const data = await call(
        this.spot.getMarginForceLiquidationRecord(
          isolatedSymbol ? { isolatedSymbol } : { endTime: end, startTime: start }
        )
      )

      return (data.rows as unknown as BinanceMarginLiquidation[])
        .filter((x) => (isolatedSymbol ? x.isIsolated : !x.isIsolated))
        .filter((x) => x.updatedTime > start && x.updatedTime < end)
    } catch (error) {
      if (String(error).includes("does not exist"))
        throw new Error(`Pair ${isolatedSymbol} does not exist`)

      throw error
    }
  }

  // https://developers.binance.com/docs/derivatives/usds-margined-futures/market-data/rest-api/Exchange-Information
  async getUsdFuturesPairs(): Promise<Array<BinancePair>> {
    const data = await call(this.usdm.getExchangeInfo())

    const symbols: BinancePair[] = data.symbols.map((x) => ({
      baseAsset: x.baseAsset,
      quoteAsset: x.quoteAsset,
      symbol: x.symbol,
    }))
    return symbols
  }

  // https://developers.binance.com/docs/derivatives/usds-margined-futures/trade/rest-api/Account-Trade-List
  async getUsdFuturesTrades(symbol: BinancePair, start: number, end: number) {
    const data = await call(this.usdm.getAccountTrades({ symbol: symbol.symbol }))

    return (data as unknown as BinanceUsdFuturesTrades[])
      .map((x) => ({ ...x, baseAsset: symbol.baseAsset, quoteAsset: symbol.quoteAsset }))
      .filter((x) => x.time > start && x.time < end)
  }

  // https://developers.binance.com/docs/derivatives/coin-margined-futures/market-data/rest-api/Exchange-Information
  // eslint-disable-next-line @typescript-eslint/member-ordering
  async getCoinFuturesSymbols(): Promise<Array<BinancePair>> {
    const data = await call(this.coinm.getExchangeInfo())

    const symbols: BinancePair[] = data.symbols.map((x) => ({
      baseAsset: x.baseAsset,
      quoteAsset: x.quoteAsset,
      symbol: x.pair,
    }))
    return symbols
  }

  // https://developers.binance.com/docs/derivatives/coin-margined-futures/trade/rest-api/Account-Trade-List
  async getCoinFuturesTrades(symbol: BinancePair, start: number, end: number) {
    const data = await call(this.coinm.getAccountTrades({ pair: symbol.symbol }))

    return (data as unknown as BinanceCoinFuturesTrades[])
      .map((x) => ({ ...x, baseAsset: symbol.baseAsset, quoteAsset: symbol.quoteAsset }))
      .filter((x) => x.time > start && x.time < end)
  }

  // https://developers.binance.com/docs/derivatives/coin-margined-futures/account/rest-api/Get-Income-History
  // eslint-disable-next-line @typescript-eslint/member-ordering
  async getCoinFuturesIncome(start: number, end: number) {
    const data = await call(
      this.coinm.getIncomeHistory({ endTime: end, limit: 1000, startTime: start })
    )
    return data as unknown as BinanceCoinFuturesIncome[]
  }

  // https://developers.binance.com/docs/derivatives/usds-margined-futures/account/rest-api/Get-Income-History
  async getUsdFuturesIncome(start: number, end: number) {
    const data = await call(
      this.usdm.getIncomeHistory({ endTime: end, limit: 1000, startTime: start })
    )
    return data as unknown as BinanceUsdFuturesIncome[]
  }

  // eslint-disable-next-line @typescript-eslint/member-ordering
  async getAccount() {
    return await call(this.spot.getAccountInformation())
  }

  async placeTestOrder() {
    return await call(
      this.spot.testNewOrder({
        quantity: 10,
        side: "BUY",
        symbol: "USDCUSDT",
        type: "MARKET",
      })
    )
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
