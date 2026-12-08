using System.Net;
using System.Net.Sockets;

namespace PortfolioApi.Security;

/// <summary>
/// Ключ посетителя для ограничения частоты запросов.
/// IPv4 — сам адрес. IPv6 — сеть /64: у одного абонента обычно целая сеть /64
/// (миллиарды адресов), и по отдельным адресам лимит на вход обходился бы сменой адреса.
/// </summary>
public static class ClientKey
{
    public static string For(HttpContext ctx)
    {
        var ip = ctx.Connection.RemoteIpAddress;
        if (ip is null) return "unknown";
        if (ip.IsIPv4MappedToIPv6) ip = ip.MapToIPv4();

        if (ip.AddressFamily == AddressFamily.InterNetworkV6)
        {
            var bytes = ip.GetAddressBytes();
            for (var i = 8; i < 16; i++) bytes[i] = 0;
            return new IPAddress(bytes) + "/64";
        }

        return ip.ToString();
    }
}
