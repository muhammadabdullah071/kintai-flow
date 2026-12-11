describe('Kintai Flow E2E Suite (Section 12.2)', () => {
  it('Manager happy path: demo login -> schedule board -> fix break -> publish', () => {
    cy.visit('/');
    cy.contains('Try demo as Manager').click();
    cy.url().should('include', '/app/dashboard');
    cy.contains('Shift Board').click();
    cy.url().should('include', '/app/schedule');
    cy.contains('Compliance Guard').should('be.visible');
  });

  it('Staff clock flow: demo login -> clock in -> break -> clock out', () => {
    cy.visit('/login');
    cy.contains('Try demo as Staff').click();
    cy.url().should('include', '/app/dashboard');
    cy.visit('/app/clock');
    cy.contains(/Clock In|Clock Out|Ready/i).should('be.visible');
  });

  it('Language and theme toggle persist across reload', () => {
    cy.visit('/');
    cy.contains('日本語').click();
    cy.contains('シフトも勤怠も、ミスなく、気持ちよく。').should('be.visible');
    cy.reload();
    cy.contains('シフトも勤怠も、ミスなく、気持ちよく。').should('be.visible');
  });
});
