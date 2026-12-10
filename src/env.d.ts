declare namespace App {
  interface Locals {
    requestId: string;
    admin?: import('./lib/admin/auth').AdminIdentity;
  }
}
