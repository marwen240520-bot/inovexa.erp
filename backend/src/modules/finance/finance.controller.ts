import { Controller, Get, Post, Delete, Body, Param, ParseIntPipe, Query, UseGuards, Request } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { FinanceService } from './finance.service';
import { BankAccountDto, BudgetDto, ExpenseDto, ExpenseListQuery, YearMonthQuery } from './finance.dto';

import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import type { AuthedRequest } from '../../common/authed-request';
@ApiTags('Finance')
@ApiBearerAuth()
@Controller('finance')
@UseGuards(JwtAuthGuard)
export class FinanceController {
  constructor(private readonly financeService: FinanceService) {}

  // Expenses
  @Get('expenses')
  async getExpenses(@Request() req: AuthedRequest, @Query() q: ExpenseListQuery) {
    return this.financeService.listExpenses(req.user.userId, q);
  }

  @Post('expenses')
  async addExpense(@Request() req: AuthedRequest, @Body() body: ExpenseDto) {
    return this.financeService.addExpense(req.user.userId, body, req.user.actorId ?? req.user.userId);
  }

  @Delete('expenses/:id')
  async deleteExpense(@Param('id', ParseIntPipe) id: number, @Request() req: AuthedRequest) {
    return this.financeService.deleteExpense(id, req.user.userId, req.user.actorId ?? req.user.userId);
  }

  // Budgets
  @Get('budgets')
  async getBudgets(@Request() req: AuthedRequest, @Query() q: YearMonthQuery) {
    // Sans année : l'année en cours (parseInt(undefined) donnait NaN, puis une erreur 500).
    return this.financeService.getBudgets(req.user.userId, q.year ?? (await this.financeService.currentYear(req.user.userId)));
  }

  @Post('budgets')
  async setBudget(@Request() req: AuthedRequest, @Body() body: BudgetDto) {
    return this.financeService.setBudget(req.user.userId, body);
  }

  @Delete('budgets/:id')
  async deleteBudget(@Param('id', ParseIntPipe) id: number, @Request() req: AuthedRequest) {
    return this.financeService.deleteBudget(id, req.user.userId);
  }

  // Bank Accounts
  @Get('accounts')
  async getBankAccounts(@Request() req: AuthedRequest) {
    return this.financeService.getBankAccounts(req.user.userId);
  }

  @Post('accounts')
  async addBankAccount(@Request() req: AuthedRequest, @Body() body: BankAccountDto) {
    return this.financeService.addBankAccount(req.user.userId, body);
  }

  @Delete('accounts/:id')
  async deleteBankAccount(@Param('id', ParseIntPipe) id: number, @Request() req: AuthedRequest) {
    return this.financeService.deleteBankAccount(id, req.user.userId);
  }

  // Stats
  @Get('stats')
  async getFinancialStats(@Request() req: AuthedRequest, @Query() q: YearMonthQuery) {
    return this.financeService.getFinancialStats(req.user.userId, q.year ?? (await this.financeService.currentYear(req.user.userId)), q.month);
  }
}
